import type {IPane, PaneClassDefinition} from '@unseenco/backstage/studio'
import type {Camera, Material, Object3D, Scene} from 'three'
import {
  eyeIcon,
  eyeOffIcon,
  frameIcon,
  isolateIcon,
  sceneInspectorIcon,
} from './icons'
import {getSheetObjectForObject3D} from './objectRegistry'
import {createDom} from './sceneInspectorDom'
import {
  objectIconKind,
  objectIconSvg,
  searchIcon,
  twistIcon,
} from './sceneInspectorIcons'
import {
  buildSceneTree,
  collectExpandedToDepth,
  computeSceneSignature,
  countSceneObjects,
  describeGeometry,
  describeMaterial,
  describeObject,
  getObjectMaterials,
  readWorldPosition,
} from './sceneInspectorData'
import type {MaterialInfo, ObjectRow, TreeRow} from './sceneInspectorData'
import {renderShadersSection} from './sceneInspectorShaders'
import {createStatsCapture, int, statsText, vec} from './sceneInspectorStats'
import {STYLE} from './sceneInspectorStyle'
import {createTexturesView, summariseTexture} from './sceneInspectorTextures'
import {createDetailsResizer} from './sceneInspectorResize'
import {createShaderErrorCollector} from './shaderInspection'
import type {ShaderError} from './shaderInspection'
import {collectMaterialTextures, formatMegabytes} from './textureInspection'
import type {SelectionSync} from './selectionSync'
import type {StudioLike} from './persistence'
import type {ThreejsRenderer} from './types'

export const SCENE_INSPECTOR_PANE_CLASS = 'threejs-inspector'

const REFRESH_INTERVAL_MS = 500
const DEFAULT_EXPAND_DEPTH = 2

export type SceneInspectorDeps = {
  studio: Pick<StudioLike, 'transaction'>
  renderer: ThreejsRenderer
  getScene: () => Scene
  /** The camera the app renders with; needed to read WebGPU shader source. */
  getCamera?: () => Camera | null | undefined
  selection: Pick<
    SelectionSync,
    'getInspectedObject' | 'setInspectedObject' | 'onInspectedObjectChange'
  >
  frame: (object: Object3D) => void
  isolate: (object: Object3D | null) => void
  getIsolatedObject: () => Object3D | null
  /**
   * Show renderer stats (draw calls, triangles…) in the footer. Off by
   * default: apps usually have their own, and reading `renderer.info` means
   * taking over its `autoReset` while the pane is open.
   */
  stats?: boolean
}

type ViewId = 'objects' | 'textures'

/** What the pane remembers when it's closed, docked or hot reloaded. */
export type SceneInspectorState = {
  view: ViewId
  query: string
  /** Height of the details area in px; null is the default share. */
  detailsHeight: number | null
}

export type SceneInspectorPane = {
  definition: PaneClassDefinition<SceneInspectorState>
  /** Call once per frame, before rendering. */
  update(): void
  /** Shader compile and link errors seen so far (WebGLRenderer only). */
  getShaderErrors(): ShaderError[]
  dispose(): void
}

// ---------------------------------------------------------------------------
// One mounted pane
// ---------------------------------------------------------------------------

type InstanceContext = {
  deps: SceneInspectorDeps
  stats: ReturnType<typeof createStatsCapture> | null
  errors: ReturnType<typeof createShaderErrorCollector>
}

function createInstance(
  {deps, stats, errors}: InstanceContext,
  node: HTMLElement,
  pane: IPane<SceneInspectorState>,
): () => void {
  const doc = node.ownerDocument
  const {selection} = deps
  const dom = createDom(doc)
  const {el, icon, kv} = dom

  // --- state ---------------------------------------------------------------
  let scene: Scene = deps.getScene()
  let expanded = collectExpandedToDepth(scene, DEFAULT_EXPAND_DEPTH)
  let query = pane.state.query
  let rows: TreeRow[] = []
  let signature: number | null = null
  let selected: Object3D | null = selection.getInspectedObject()
  let focusObject: Object3D | null = null
  let view = pane.state.view
  let errorKey = ''
  let showErrorList = false
  let errorMaterials = new Set<string>()
  const rowEls = new Map<Object3D, HTMLElement>()
  const shaderOpenState = new Set<string>()
  let positionEl: HTMLElement | null = null
  const timeouts = new Set<ReturnType<typeof setTimeout>>()
  let unmounted = false

  // --- DOM -----------------------------------------------------------------
  const root = el('div', 'bs3-root')
  const style = el('style', undefined, STYLE)

  const views = el('div', 'bs3-views')
  const seg = el('div', 'bs-segmented')
  seg.setAttribute('role', 'group')
  seg.setAttribute('aria-label', 'View')
  const viewButtons = (
    [
      ['objects', 'Objects'],
      ['textures', 'Textures'],
    ] as const
  ).map(([id, label]) => {
    const b = el('button', 'bs-segmented-option', label)
    b.type = 'button'
    b.dataset.view = id
    return b
  })
  const counts = viewButtons.map((b) => {
    const count = el('span', 'bs3-count')
    b.append(count)
    return count
  })
  seg.append(...viewButtons)
  views.append(seg)

  const errBar = el('button', 'bs3-errbar')
  errBar.type = 'button'
  errBar.hidden = true
  const errList = el('div', 'bs3-errlist')
  errList.hidden = true

  const objectsView = el('div')
  objectsView.style.cssText =
    'flex:1 1 0;min-height:0;display:flex;flex-direction:column'
  const search = el('div', 'bs3-search')
  const input = el('input')
  input.type = 'search'
  input.placeholder = 'Search objects'
  input.setAttribute('aria-label', 'Search objects')
  input.autocomplete = 'off'
  input.spellcheck = false
  input.value = query
  search.append(icon(searchIcon), input)

  const treeWrap = el('div', 'bs3-pane bs3-treewrap')
  const tree = el('div', 'bs3-tree')
  tree.setAttribute('role', 'tree')
  tree.setAttribute('aria-label', 'Scene objects')
  treeWrap.append(tree)

  const details = el('div', 'bs3-pane bs3-details')
  const resizer = createDetailsResizer({
    dom,
    container: objectsView,
    above: treeWrap,
    details,
    height: pane.state.detailsHeight,
    onChange: (detailsHeight) => pane.setState({detailsHeight}),
  })
  objectsView.append(search, treeWrap, resizer.element, details)

  const textures = createTexturesView({
    dom,
    renderer: deps.renderer,
    getScene: () => scene,
    onSummary: ({count, totalBytes}) => {
      counts[1].textContent = `${int(count)} · ${formatMegabytes(totalBytes)}`
      viewButtons[1].title = `${int(count)} textures, ${formatMegabytes(totalBytes)} of GPU memory (estimated)`
    },
  })
  textures.element.hidden = true

  const footer = stats ? el('div', 'bs3-footer') : null
  root.append(style, views, errBar, errList, objectsView, textures.element)
  if (footer) root.append(footer)
  node.append(root)

  // --- helpers -------------------------------------------------------------
  const activeElement = (): Element | null =>
    (root.getRootNode() as Document | ShadowRoot).activeElement ?? null

  const objectRows = (): ObjectRow[] =>
    rows.filter((row): row is ObjectRow => row.kind === 'object')

  const setTimer = (fn: () => void, ms: number) => {
    const handle = setTimeout(() => {
      timeouts.delete(handle)
      fn()
    }, ms)
    timeouts.add(handle)
    return handle
  }

  const makeButton = (
    action: string,
    title: string,
    svg: string,
    active: boolean,
    tabbable: boolean,
  ): HTMLButtonElement => {
    const button = el('button', 'bs3-btn')
    button.type = 'button'
    button.dataset.action = action
    button.title = title
    button.setAttribute('aria-label', title)
    button.tabIndex = tabbable ? 0 : -1
    if (active) button.dataset.active = ''
    button.append(icon(svg))
    return button
  }

  const buttonsOf = (row: HTMLElement) =>
    row.querySelectorAll<HTMLButtonElement>('button[data-action]')

  // --- views and errors ------------------------------------------------------
  const setView = (next: ViewId) => {
    view = next
    if (pane.state.view !== next) pane.setState({view: next})
    for (const b of viewButtons) {
      b.setAttribute('aria-pressed', String(b.dataset.view === next))
    }
    objectsView.hidden = next !== 'objects'
    textures.element.hidden = next !== 'textures'
    textures.update()
  }

  const objectsUsing = (uuid: string): Object3D[] => {
    const found: Object3D[] = []
    scene.traverse((object) => {
      if (getObjectMaterials(object).some((m) => m.uuid === uuid)) {
        found.push(object)
      }
    })
    return found
  }

  const renderErrorChrome = () => {
    const list = errors.getErrors()
    const key = list.map((e) => e.id).join(',')
    if (key === errorKey) return false
    errorKey = key
    errorMaterials = new Set(list.map((e) => e.materialUuid).filter(Boolean))
    errBar.hidden = list.length === 0
    if (list.length === 0) showErrorList = false
    errBar.replaceChildren()
    const dot = el('span', 'bs3-dot')
    dot.dataset.error = ''
    errBar.append(
      dot,
      el(
        'span',
        undefined,
        `${list.length} shader ${list.length === 1 ? 'error' : 'errors'}`,
      ),
    )
    errBar.setAttribute('aria-expanded', String(showErrorList))
    errList.hidden = !showErrorList
    errList.replaceChildren(
      ...list.map((error) => {
        const item = el('button')
        item.type = 'button'
        const name = error.materialName
          ? `${error.materialType} “${error.materialName}”`
          : error.materialType
        item.append(
          el('span', undefined, `${name} · ${error.stage}`),
          el('small', undefined, error.log.split('\n')[0] || 'No log'),
        )
        item.addEventListener('click', () => {
          setView('objects')
          const target = error.materialUuid
            ? objectsUsing(error.materialUuid)[0]
            : undefined
          if (target) selection.setInspectedObject(target)
        })
        return item
      }),
    )
    return true
  }

  // --- tree ----------------------------------------------------------------
  const highlighted = (name: string): Node[] => {
    const q = query.trim().toLowerCase()
    const at = q ? name.toLowerCase().indexOf(q) : -1
    if (at < 0) return [doc.createTextNode(name)]
    return [
      doc.createTextNode(name.slice(0, at)),
      el('span', 'bs3-mark', name.slice(at, at + q.length)),
      doc.createTextNode(name.slice(at + q.length)),
    ]
  }

  const rowHasError = (object: Object3D): boolean =>
    errorMaterials.size > 0 &&
    getObjectMaterials(object).some((m) => errorMaterials.has(m.uuid))

  const createRowElement = (row: ObjectRow, index: number): HTMLElement => {
    const {object} = row
    const item = el('div', 'bs3-row')
    item.setAttribute('role', 'treeitem')
    item.dataset.index = String(index)
    item.style.setProperty('--depth', String(row.depth))
    item.setAttribute('aria-level', String(row.depth + 1))
    if (row.hasChildren) {
      item.setAttribute('aria-expanded', String(row.expanded))
    }
    const isSelected = object === selected
    item.setAttribute('aria-selected', String(isSelected))
    if (isSelected) item.dataset.selected = ''
    if (row.hidden) item.dataset.hidden = ''
    const isTabStop = object === focusObject
    item.tabIndex = isTabStop ? 0 : -1

    const twist = el('span', 'bs3-tw')
    twist.dataset.twist = ''
    if (!row.hasChildren) twist.dataset.leaf = ''
    else if (!row.expanded) twist.dataset.collapsed = ''
    twist.append(icon(twistIcon))

    const kind = el('span', 'bs3-ic')
    kind.append(icon(objectIconSvg(objectIconKind(object))))

    const name = el('span', 'bs3-name')
    if (row.name) name.append(...highlighted(row.name))
    else {
      name.textContent = 'unnamed'
      name.dataset.unnamed = ''
    }

    const end = el('span', 'bs3-end')
    if (rowHasError(object)) {
      const dot = el('span', 'bs3-dot')
      dot.dataset.error = ''
      dot.title = 'Shader error'
      end.append(dot)
    }
    if (row.registered) {
      const dot = el('span', 'bs3-dot')
      dot.title = 'In Backstage'
      end.append(dot)
    }
    end.append(el('span', 'bs3-type', row.typeLabel))

    const actions = el('span', 'bs3-actions')
    const isolatedHere = deps.getIsolatedObject() === object
    const eye = makeButton(
      'visible',
      object.visible ? 'Hide object' : 'Show object',
      object.visible ? eyeIcon : eyeOffIcon,
      !object.visible,
      isTabStop,
    )
    actions.append(
      eye,
      makeButton('frame', 'Frame object', frameIcon, false, isTabStop),
      makeButton(
        'isolate',
        isolatedHere ? 'Show everything' : 'Isolate object',
        isolateIcon,
        isolatedHere,
        isTabStop,
      ),
    )

    item.append(twist, kind, name, end, actions)
    return item
  }

  const renderTree = () => {
    const scrollTop = treeWrap.scrollTop
    const hadFocus = tree.contains(activeElement())

    rows = buildSceneTree({root: scene, expanded, query})
    const objects = objectRows()
    if (!focusObject || !objects.some((row) => row.object === focusObject)) {
      focusObject =
        (selected && objects.find((row) => row.object === selected)?.object) ||
        objects[0]?.object ||
        null
    }

    rowEls.clear()
    const fragment = doc.createDocumentFragment()
    rows.forEach((row, index) => {
      if (row.kind === 'more') {
        const more = el(
          'div',
          'bs3-more',
          `… ${int(row.count)} more, narrow the search`,
        )
        more.setAttribute('role', 'none')
        fragment.append(more)
        return
      }
      const item = createRowElement(row, index)
      rowEls.set(row.object, item)
      fragment.append(item)
    })
    if (rows.length === 0) {
      const none = el('div', 'bs3-empty', 'No matching objects')
      none.setAttribute('role', 'none')
      fragment.append(none)
    }
    tree.replaceChildren(fragment)
    treeWrap.scrollTop = scrollTop
    if (hadFocus && focusObject) rowEls.get(focusObject)?.focus()
  }

  const applySelection = () => {
    for (const [object, item] of rowEls) {
      const isSelected = object === selected
      item.setAttribute('aria-selected', String(isSelected))
      if (isSelected) item.dataset.selected = ''
      else delete item.dataset.selected
    }
  }

  const setFocusObject = (object: Object3D | null) => {
    if (object === focusObject) return
    const previous = focusObject && rowEls.get(focusObject)
    focusObject = object
    const next = object && rowEls.get(object)
    for (const [item, tab] of [
      [previous, false],
      [next, true],
    ] as const) {
      if (!item) continue
      item.tabIndex = tab ? 0 : -1
      buttonsOf(item).forEach((b) => (b.tabIndex = tab ? 0 : -1))
    }
  }

  const scrollSelectedIntoView = () => {
    const item = selected && rowEls.get(selected)
    // Not in jsdom.
    ;(item as {scrollIntoView?: (o: object) => void} | null)?.scrollIntoView?.({
      block: 'nearest',
    })
  }

  const expandAncestors = (object: Object3D): boolean => {
    let changed = false
    for (let p = object.parent; p; p = p.parent) {
      if (!expanded.has(p)) {
        expanded.add(p)
        changed = true
      }
      if (p === scene) break
    }
    return changed
  }

  // --- details -------------------------------------------------------------
  const flag = (value: boolean) => (value ? 'yes' : 'no')

  const openTexture = (texture: unknown) => {
    setView('textures')
    textures.open(texture)
  }

  const renderMaterial = (
    parent: HTMLElement,
    info: MaterialInfo,
    material: Material,
  ) => {
    parent.append(
      el(
        'div',
        'bs3-sub',
        info.name ? `${info.type} “${info.name}”` : info.type,
      ),
    )
    kv(parent, 'uuid', info.uuid, true)
    if (info.flags.length) kv(parent, 'flags', info.flags.join(', '))
    if (info.uniformCount) kv(parent, 'uniforms', String(info.uniformCount))
    if (info.nodeSlots.length) kv(parent, 'nodes', info.nodeSlots.join(', '))
    for (const {texture, label} of collectMaterialTextures(material)) {
      const row = el('div', 'bs3-kv')
      const link = el('button', 'bs3-link', summariseTexture(texture))
      link.type = 'button'
      link.title = 'Open in the texture viewer'
      link.addEventListener('click', () => openTexture(texture))
      const value = el('div', 'bs3-v')
      value.append(link)
      row.append(el('div', 'bs3-k', label), value)
      parent.append(row)
    }
  }

  const copyUuid = async (object: Object3D, button: HTMLButtonElement) => {
    const label = button.textContent
    try {
      await navigator.clipboard.writeText(object.uuid)
      button.textContent = 'Copied'
    } catch {
      button.textContent = 'Copy failed'
    }
    setTimer(() => (button.textContent = label), 1200)
  }

  const renderDetails = () => {
    positionEl = null
    resizer.element.hidden = !selected
    if (!selected) {
      details.replaceChildren(
        el('div', 'bs3-empty', 'Select an object to see its details.'),
      )
      return
    }
    const object = selected
    const info = describeObject(object)
    const fragment = doc.createDocumentFragment()
    const box = el('div')
    fragment.append(box)

    const tools = el('div', 'bs3-tools')
    const log = el('button', 'bs-button bs3-tool', 'Log to console')
    log.type = 'button'
    log.dataset.variant = 'ghost'
    log.title = 'Logs the object to the console and sets window.$object3d'
    log.addEventListener('click', () => {
      ;(globalThis as {$object3d?: unknown}).$object3d = object
      console.log(object)
    })
    const copy = el('button', 'bs-button bs3-tool', 'Copy uuid')
    copy.type = 'button'
    copy.dataset.variant = 'ghost'
    copy.title = 'Copy the object’s uuid to the clipboard'
    copy.addEventListener('click', () => void copyUuid(object, copy))
    tools.append(log, copy)
    box.append(tools)

    box.append(el('div', 'bs3-sect', 'Object'))
    kv(box, 'type', info.typeLabel)
    kv(box, 'name', info.name || '—')
    kv(box, 'uuid', info.uuid, true)
    positionEl = kv(box, 'world position', vec(info.worldPosition), true)
    kv(box, 'visible', flag(info.visible))
    kv(box, 'layers', info.layers.join(', ') || 'none')
    kv(box, 'renderOrder', String(info.renderOrder))
    kv(
      box,
      'shadows',
      `cast ${flag(info.castShadow)}, receive ${flag(info.receiveShadow)}`,
    )
    kv(box, 'frustumCulled', flag(info.frustumCulled))
    if (info.instanceCount !== null) {
      kv(box, 'instances', int(info.instanceCount))
    }
    kv(
      box,
      'children',
      `${int(info.childCount)} (${int(info.descendantCount)} in subtree)`,
    )
    if (info.subtreeTriangles > 0) {
      kv(box, 'subtree tris', int(info.subtreeTriangles))
    }

    const geometry = (object as unknown as {geometry?: unknown}).geometry
    if (
      geometry &&
      (geometry as {isBufferGeometry?: boolean}).isBufferGeometry
    ) {
      const g = describeGeometry(geometry as never)
      box.append(el('div', 'bs3-sect', 'Geometry'))
      kv(box, 'type', g.type)
      kv(box, 'vertices', int(g.vertices))
      kv(box, 'triangles', int(g.triangles))
      kv(box, 'indexed', flag(g.indexed))
      if (g.groups) kv(box, 'groups', String(g.groups))
      if (g.boundingBoxSize) kv(box, 'size', vec(g.boundingBoxSize), true)
      for (const attribute of g.attributes) {
        kv(
          box,
          attribute.name,
          `${attribute.itemSize}×${int(attribute.count)} ${attribute.arrayType}`,
          true,
        )
      }
      if (g.morphAttributes.length) {
        kv(box, 'morph targets', g.morphAttributes.join(', '))
      }
    }

    const materials = getObjectMaterials(object)
    if (materials.length) {
      box.append(el('div', 'bs3-sect', 'Material'))
      for (const material of materials) {
        renderMaterial(box, describeMaterial(material), material)
      }
      renderShadersSection(
        box,
        {
          dom,
          renderer: deps.renderer,
          getScene: () => scene,
          getCamera: deps.getCamera,
          getErrors: () => errors.getErrors(),
          openState: shaderOpenState,
          setTimer,
        },
        object,
        materials,
      )
    }

    details.replaceChildren(fragment)
  }

  // --- actions -------------------------------------------------------------
  const refresh = () => {
    if (unmounted) return
    const next = computeSceneSignature(scene)
    const errorsChanged = renderErrorChrome()
    if (next === signature && !errorsChanged) return
    signature = next
    counts[0].textContent = int(countSceneObjects(scene))
    renderTree()
    renderDetails()
  }

  const scheduleRefresh = () => {
    refresh()
    // Sheet writes land on a later tick.
    setTimer(refresh, 60)
  }

  const toggleVisible = (object: Object3D) => {
    const next = !object.visible
    const sheetObject = getSheetObjectForObject3D(object)
    const value = (sheetObject?.value as {visible?: unknown} | undefined)
      ?.visible
    const pointer = (sheetObject?.props as {visible?: unknown} | undefined)
      ?.visible
    if (sheetObject && typeof value === 'boolean' && pointer) {
      deps.studio.transaction((api) => api.set(pointer, next))
    } else {
      object.visible = next
    }
    signature = null
    scheduleRefresh()
  }

  const toggleIsolate = (object: Object3D) => {
    deps.isolate(deps.getIsolatedObject() === object ? null : object)
    signature = null
    refresh()
  }

  const setExpanded = (object: Object3D, open: boolean) => {
    if (query) return
    if (open) expanded.add(object)
    else expanded.delete(object)
    renderTree()
  }

  const rowOf = (target: EventTarget | null): ObjectRow | null => {
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>(
      '[data-index]',
    )
    if (!item || !tree.contains(item)) return null
    const row = rows[Number(item.dataset.index)]
    return row?.kind === 'object' ? row : null
  }

  const onTreeClick = (event: MouseEvent) => {
    const row = rowOf(event.target)
    if (!row) return
    const target = event.target as HTMLElement
    const button = target.closest<HTMLButtonElement>('button[data-action]')
    setFocusObject(row.object)
    if (button) {
      if (button.dataset.action === 'visible') toggleVisible(row.object)
      else if (button.dataset.action === 'frame') deps.frame(row.object)
      else if (button.dataset.action === 'isolate') toggleIsolate(row.object)
      return
    }
    if (target.closest('[data-twist]')) {
      if (row.hasChildren) setExpanded(row.object, !row.expanded)
      return
    }
    selection.setInspectedObject(row.object)
  }

  const onTreeDoubleClick = (event: MouseEvent) => {
    const row = rowOf(event.target)
    if (!row || (event.target as HTMLElement).closest('button, [data-twist]')) {
      return
    }
    deps.frame(row.object)
  }

  const focusRow = (object: Object3D | undefined) => {
    if (!object) return
    setFocusObject(object)
    rowEls.get(object)?.focus()
  }

  const onTreeKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    if (
      target.closest('button') &&
      (event.key === 'Enter' || event.key === ' ')
    ) {
      return
    }
    const objects = objectRows()
    const index = objects.findIndex((row) => row.object === focusObject)
    const current = objects[index]
    if (!current) return

    let handled = true
    switch (event.key) {
      case 'ArrowDown':
        focusRow(objects[Math.min(index + 1, objects.length - 1)].object)
        break
      case 'ArrowUp':
        focusRow(objects[Math.max(index - 1, 0)].object)
        break
      case 'Home':
        focusRow(objects[0].object)
        break
      case 'End':
        focusRow(objects[objects.length - 1].object)
        break
      case 'ArrowRight':
        if (current.hasChildren && !current.expanded) {
          setExpanded(current.object, true)
        } else if (current.expanded) {
          const child = objects[index + 1]
          if (child && child.depth > current.depth) focusRow(child.object)
        }
        break
      case 'ArrowLeft':
        if (current.expanded && !query) {
          setExpanded(current.object, false)
        } else {
          for (let i = index - 1; i >= 0; i--) {
            if (objects[i].depth < current.depth) {
              focusRow(objects[i].object)
              break
            }
          }
        }
        break
      case 'Enter':
      case ' ':
        selection.setInspectedObject(current.object)
        break
      default:
        handled = false
    }
    if (handled) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const onTreeFocusIn = (event: FocusEvent) => {
    const row = rowOf(event.target)
    if (row) setFocusObject(row.object)
  }

  // Keys typed here must not reach Studio's shortcuts.
  const stopKey = (event: KeyboardEvent) => event.stopPropagation()
  const onInputKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Escape' && input.value) {
      input.value = ''
      onInput()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      const first = objectRows()[0]?.object
      const target =
        (focusObject && rowEls.has(focusObject) && focusObject) || first
      if (target) focusRow(target)
    }
  }
  function onInput() {
    query = input.value
    pane.setState({query})
    renderTree()
  }

  const onViewClick = (event: MouseEvent) => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-view]')
      ?.dataset.view as ViewId | undefined
    if (id) setView(id)
  }

  const onErrorBarClick = () => {
    showErrorList = !showErrorList
    errBar.setAttribute('aria-expanded', String(showErrorList))
    errList.hidden = !showErrorList
  }

  // --- selection from elsewhere -------------------------------------------
  const onInspectedChange = (object: Object3D | null) => {
    if (unmounted) return
    selected = object
    if (object) {
      focusObject = object
      if (expandAncestors(object) || !rowEls.has(object)) renderTree()
      else applySelection()
      scrollSelectedIntoView()
    } else {
      applySelection()
    }
    renderDetails()
  }

  // --- tick ----------------------------------------------------------------
  const updateFooter = () => {
    if (!stats || !footer) return
    const current = stats.read()
    footer.textContent = current ? statsText(current) : 'No renderer stats'
  }

  const tick = () => {
    if (doc.hidden) return
    stats?.checkStale()
    const currentScene = deps.getScene()
    if (currentScene !== scene) {
      scene = currentScene
      expanded = collectExpandedToDepth(scene, DEFAULT_EXPAND_DEPTH)
      focusObject = null
      signature = null
    }
    const inspected = selection.getInspectedObject()
    if (inspected !== selected) {
      onInspectedChange(inspected)
    }
    refresh()
    textures.update()
    if (selected && positionEl) {
      positionEl.textContent = vec(readWorldPosition(selected))
    }
    updateFooter()
  }

  // --- go ------------------------------------------------------------------
  tree.addEventListener('click', onTreeClick)
  tree.addEventListener('dblclick', onTreeDoubleClick)
  tree.addEventListener('keydown', onTreeKeyDown)
  tree.addEventListener('focusin', onTreeFocusIn)
  seg.addEventListener('click', onViewClick)
  errBar.addEventListener('click', onErrorBarClick)
  input.addEventListener('input', onInput)
  input.addEventListener('keydown', onInputKeyDown)
  input.addEventListener('keyup', stopKey)
  input.addEventListener('keypress', stopKey)

  if (selected) {
    focusObject = selected
    expandAncestors(selected)
  }
  setView(view)
  refresh()
  scrollSelectedIntoView()
  updateFooter()

  const unsubscribeInspected =
    selection.onInspectedObjectChange(onInspectedChange)
  const interval = setInterval(tick, REFRESH_INTERVAL_MS)

  return () => {
    if (unmounted) return
    unmounted = true
    clearInterval(interval)
    unsubscribeInspected()
    for (const handle of timeouts) clearTimeout(handle)
    timeouts.clear()
    textures.dispose()
    resizer.dispose()
    root.remove()
    rowEls.clear()
    rows = []
  }
}

// ---------------------------------------------------------------------------
// Studio notifications
// ---------------------------------------------------------------------------

/**
 * Studio publishes `notify` on a global (`window.__BackstageJS_Notifications`,
 * see `backstage/shared/src/globalVariableNames.ts`); there is no
 * `studio.notify`, but honour one if a Studio ever grows it.
 */
function notifyError(studio: unknown, title: string, message: string) {
  try {
    const own = (studio as {notify?: {error?: (t: string, m: string) => void}})
      .notify?.error
    if (typeof own === 'function') return own(title, message)
    const global = (
      globalThis as {
        __BackstageJS_Notifications?: {
          notify?: {error?: (t: string, m: string) => void}
        }
      }
    ).__BackstageJS_Notifications
    global?.notify?.error?.(title, message)
  } catch {
    // A failed toast must not break the render loop.
  }
}

// ---------------------------------------------------------------------------
// Pane definition
// ---------------------------------------------------------------------------

export function createSceneInspectorPane(
  deps: SceneInspectorDeps,
): SceneInspectorPane {
  // Stats are opt-in: without them `renderer.info` is never touched.
  const stats = deps.stats ? createStatsCapture(deps.renderer) : null
  const errors = createShaderErrorCollector(deps.renderer, {
    getScene: () => deps.getScene(),
  })
  const notified = new Set<string>()
  const unsubscribeErrors = errors.onError((error) => {
    const key = error.materialUuid || `error-${error.id}`
    if (notified.has(key)) return
    notified.add(key)
    const material = error.materialName
      ? `${error.materialType} “${error.materialName}”`
      : error.materialType
    notifyError(
      deps.studio,
      'Shader error',
      `${material} failed to compile (${error.stage}). Open the scene inspector for the log.`,
    )
  })
  const unmounts = new Map<string, () => void>()
  let disposed = false

  const unmountPane = (paneId: string) => {
    const unmount = unmounts.get(paneId)
    if (!unmount) return
    unmounts.delete(paneId)
    unmount()
    stats?.release()
  }

  return {
    definition: {
      class: SCENE_INSPECTOR_PANE_CLASS,
      title: 'Scene inspector',
      icon: sceneInspectorIcon,
      defaultSize: {width: 340, height: 560},
      defaultState: {view: 'objects', query: '', detailsHeight: null},
      mount({paneId, node, pane}) {
        if (disposed) return () => {}
        unmountPane(paneId)
        stats?.retain()
        unmounts.set(paneId, createInstance({deps, stats, errors}, node, pane))
        return () => unmountPane(paneId)
      },
    },
    update() {
      stats?.update()
    },
    getShaderErrors: () => errors.getErrors(),
    dispose() {
      disposed = true
      for (const paneId of [...unmounts.keys()]) unmountPane(paneId)
      stats?.dispose()
      unsubscribeErrors()
      errors.dispose()
    },
  }
}
