/*
 * @jest-environment jsdom
 */
import {
  Group,
  Mesh,
  BoxGeometry,
  MeshBasicMaterial,
  Scene,
  DataTexture,
} from 'three'
import type {Object3D} from 'three'
import type {ISheetObject} from '@unseenco/backstage'
import type {IPane} from '@unseenco/backstage/studio'
import {
  getSheetObjectForObject3D,
  registerObjectLink,
  unregisterObjectLink,
} from './objectRegistry'
import {createSceneInspectorPane} from './sceneInspectorPane'
import type {
  SceneInspectorDeps,
  SceneInspectorPane,
  SceneInspectorState,
} from './sceneInspectorPane'

/** Stands in for Studio's pane handle: saved state outlives a mount. */
function createPaneHandle(definition: SceneInspectorPane['definition']) {
  let state = definition.defaultState!
  return {
    get state() {
      return state
    },
    setState: jest.fn((partial: Partial<SceneInspectorState>) => {
      state = {...state, ...partial}
    }),
  }
}

function mountWith(
  {definition}: SceneInspectorPane,
  paneId: string,
  node: HTMLElement,
  handle = createPaneHandle(definition),
) {
  const context = {paneId, node, pane: handle as unknown as IPane<never>}
  return definition.mount(context as never) as () => void
}

function setup(overrides: Partial<SceneInspectorDeps> = {}) {
  const scene = new Scene()
  const group = new Group()
  group.name = 'Group'
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
  mesh.name = 'Crate'
  group.add(mesh)
  scene.add(group)

  let inspected: Object3D | null = null
  const listeners = new Set<(o: Object3D | null) => void>()
  const selection = {
    getInspectedObject: () => inspected,
    setInspectedObject: jest.fn((o: Object3D | null) => {
      inspected = o
      listeners.forEach((l) => l(o))
    }),
    onInspectedObjectChange: (cb: (o: Object3D | null) => void) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
  const info = {
    autoReset: true,
    reset: jest.fn(),
    render: {calls: 3, triangles: 12, points: 0, lines: 0},
    memory: {geometries: 1, textures: 0},
    programs: [],
  }
  const renderer = {isWebGLRenderer: true, info, domElement: {}, debug: {}}
  const deps: SceneInspectorDeps = {
    studio: {transaction: jest.fn()},
    renderer: renderer as never,
    getScene: () => scene,
    selection,
    frame: jest.fn(),
    isolate: jest.fn(),
    getIsolatedObject: () => null,
    stats: true,
    ...overrides,
  }
  const pane = createSceneInspectorPane(deps)
  const node = document.createElement('div')
  document.body.append(node)
  return {
    pane,
    deps,
    node,
    scene,
    group,
    mesh,
    info,
    renderer,
    selection,
    listeners,
  }
}

const rowFor = (node: HTMLElement, name: string) =>
  Array.from(node.querySelectorAll<HTMLElement>('[role=treeitem]')).find(
    (row) => row.querySelector('.bs3-name')?.textContent === name,
  )!

beforeEach(() => {
  jest.useFakeTimers()
  document.body.innerHTML = ''
})
afterEach(() => {
  jest.useRealTimers()
})

describe('scene inspector pane', () => {
  it('mounts and renders rows with a tree role', () => {
    const {pane, node} = setup()
    mountWith(pane, 'a', node)
    expect(node.querySelector('[role=tree]')).not.toBeNull()
    const rows = Array.from(node.querySelectorAll('[role=treeitem]'))
    expect(rows.map((r) => r.querySelector('.bs3-name')?.textContent)).toEqual([
      'unnamed',
      'Group',
      'Crate',
    ])
    expect(rowFor(node, 'Group').getAttribute('aria-expanded')).toBe('true')
    expect(node.querySelector('.bs3-footer')?.textContent).toContain('WebGL 2')
  })

  it('selects on click and highlights selection made elsewhere', () => {
    const {pane, node, mesh, selection} = setup()
    mountWith(pane, 'a', node)
    rowFor(node, 'Crate').click()
    expect(selection.setInspectedObject).toHaveBeenCalledWith(mesh)
    expect(rowFor(node, 'Crate').getAttribute('aria-selected')).toBe('true')
    expect(node.querySelector('.bs3-details')?.textContent).toContain(
      'BoxGeometry',
    )
    selection.setInspectedObject(null)
    expect(rowFor(node, 'Crate').getAttribute('aria-selected')).toBe('false')
  })

  it('expands collapsed ancestors of an object selected elsewhere', () => {
    const {pane, node, mesh, group, selection} = setup()
    const deep = new Group()
    deep.name = 'Deep'
    const leaf = new Group()
    leaf.name = 'Leaf'
    deep.add(leaf)
    mesh.add(deep)
    mountWith(pane, 'a', node)
    expect(node.textContent).not.toContain('Leaf')
    selection.setInspectedObject(leaf)
    expect(rowFor(node, 'Leaf').getAttribute('aria-selected')).toBe('true')
    expect(group.children).toContain(mesh)
  })

  it('toggles visibility directly for unregistered objects', () => {
    const {pane, node, mesh, deps} = setup()
    mountWith(pane, 'a', node)
    rowFor(node, 'Crate')
      .querySelector<HTMLButtonElement>('button[data-action=visible]')!
      .click()
    expect(mesh.visible).toBe(false)
    expect(rowFor(node, 'Crate').hasAttribute('data-hidden')).toBe(true)
    expect(deps.studio.transaction).not.toHaveBeenCalled()
  })

  it('writes visibility through a transaction when registered with a visible prop', () => {
    const {pane, node, mesh, deps} = setup()
    const pointer = {path: 'visible'}
    const set = jest.fn()
    ;(deps.studio.transaction as jest.Mock).mockImplementation((fn) =>
      fn({set}),
    )
    registerObjectLink(mesh, {
      value: {visible: true},
      props: {visible: pointer},
    } as unknown as ISheetObject)
    mountWith(pane, 'a', node)
    expect(
      rowFor(node, 'Crate').querySelector('.bs3-dot')?.getAttribute('title'),
    ).toBe('In Backstage')
    rowFor(node, 'Crate')
      .querySelector<HTMLButtonElement>('button[data-action=visible]')!
      .click()
    expect(set).toHaveBeenCalledWith(pointer, false)
    expect(mesh.visible).toBe(true)
    unregisterObjectLink(mesh, getSheetObjectForObject3D(mesh)!)
  })

  it('frames on double click and via the button', () => {
    const {pane, node, mesh, deps} = setup()
    mountWith(pane, 'a', node)
    rowFor(node, 'Crate').dispatchEvent(
      new MouseEvent('dblclick', {bubbles: true}),
    )
    rowFor(node, 'Crate')
      .querySelector<HTMLButtonElement>('button[data-action=frame]')!
      .click()
    expect(deps.frame).toHaveBeenCalledTimes(2)
    expect(deps.frame).toHaveBeenCalledWith(mesh)
    rowFor(node, 'Crate')
      .querySelector<HTMLButtonElement>('button[data-action=isolate]')!
      .click()
    expect(deps.isolate).toHaveBeenCalledWith(mesh)
  })

  it('filters with the search box and stops key events reaching Studio', () => {
    const {pane, node} = setup()
    mountWith(pane, 'a', node)
    const input = node.querySelector('input')!
    input.value = 'crate'
    input.dispatchEvent(new Event('input'))
    expect(node.querySelectorAll('[role=treeitem]')).toHaveLength(3)
    input.value = 'nothing-matches'
    input.dispatchEvent(new Event('input'))
    expect(node.querySelectorAll('[role=treeitem]')).toHaveLength(0)

    const outside = jest.fn()
    document.addEventListener('keydown', outside)
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'f', bubbles: true}))
    expect(outside).not.toHaveBeenCalled()
    document.removeEventListener('keydown', outside)
  })

  it('escapes names containing HTML', () => {
    const {pane, node, mesh} = setup()
    mesh.name = '<img src=x onerror=alert(1)>'
    mountWith(pane, 'a', node)
    expect(node.querySelector('img')).toBeNull()
    expect(rowFor(node, mesh.name)).toBeTruthy()
  })

  it('re-renders when the scene changes, on the next tick', () => {
    const {pane, node, group} = setup()
    mountWith(pane, 'a', node)
    const extra = new Group()
    extra.name = 'Added'
    group.add(extra)
    expect(node.textContent).not.toContain('Added')
    jest.advanceTimersByTime(500)
    expect(node.textContent).toContain('Added')
  })

  it('re-roots when the active scene changes', () => {
    const next = new Scene()
    next.name = 'Other'
    const second = new Group()
    second.name = 'Second'
    next.add(second)
    let current: Scene | null = null
    const {pane, node, scene} = setup({getScene: () => current ?? scene})
    mountWith(pane, 'a', node)
    current = next
    jest.advanceTimersByTime(500)
    expect(node.textContent).toContain('Second')
    expect(node.textContent).not.toContain('Crate')
  })

  it('takes over info.autoReset while open and restores it on unmount', () => {
    const {pane, node, info} = setup()
    const unmount = mountWith(pane, 'a', node)
    expect(info.autoReset).toBe(true)
    pane.update()
    expect(info.autoReset).toBe(false)
    expect(info.reset).toHaveBeenCalledTimes(1)
    pane.update()
    expect(info.reset).toHaveBeenCalledTimes(2)
    unmount()
    expect(info.autoReset).toBe(true)
    expect(jest.getTimerCount()).toBe(0)
    expect(node.querySelector('.bs3-root')).toBeNull()
    pane.update()
    expect(info.autoReset).toBe(true)
  })

  it('leaves an app-managed autoReset alone', () => {
    const {pane, node, info} = setup()
    info.autoReset = false
    const unmount = mountWith(pane, 'a', node)
    pane.update()
    expect(info.reset).not.toHaveBeenCalled()
    unmount()
    expect(info.autoReset).toBe(false)
  })

  it('gives autoReset back when the app stops calling update()', () => {
    const {pane, node, info} = setup()
    mountWith(pane, 'a', node)
    pane.update()
    expect(info.autoReset).toBe(false)
    jest.advanceTimersByTime(3000)
    expect(info.autoReset).toBe(true)
  })

  it('survives several mounts in a row and cleans up on dispose', () => {
    const {pane, node, info} = setup()
    for (let i = 0; i < 3; i++) {
      const unmount = mountWith(pane, 'p', node)
      pane.update()
      unmount()
    }
    expect(jest.getTimerCount()).toBe(0)
    expect(info.autoReset).toBe(true)

    mountWith(pane, 'one', node)
    mountWith(pane, 'two', document.createElement('div'))
    pane.update()
    pane.dispose()
    expect(jest.getTimerCount()).toBe(0)
    expect(info.autoReset).toBe(true)
    expect(node.querySelector('.bs3-root')).toBeNull()
  })

  it('does nothing while the document is hidden', () => {
    const {pane, node, group} = setup()
    mountWith(pane, 'a', node)
    const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const extra = new Group()
    extra.name = 'Added'
    group.add(extra)
    jest.advanceTimersByTime(1000)
    expect(node.textContent).not.toContain('Added')
    hidden.mockRestore()
  })
  it('shows no stats and never touches renderer.info unless asked', () => {
    const {pane, node, info, renderer} = setup({stats: false})
    const reads = jest.fn()
    for (const key of ['autoReset', 'render', 'memory', 'programs', 'reset']) {
      const value = (info as Record<string, unknown>)[key]
      Object.defineProperty(info, key, {
        get() {
          reads(key)
          return value
        },
        set() {
          reads(`set ${key}`)
        },
        configurable: true,
      })
    }
    const unmount = mountWith(pane, 'a', node)
    pane.update()
    jest.advanceTimersByTime(3000)
    expect(node.querySelector('.bs3-footer')).toBeNull()
    expect(reads).not.toHaveBeenCalled()
    unmount()
    expect(reads).not.toHaveBeenCalled()
    expect(renderer.info).toBe(info)
  })

  it('draws tree rows like the outline: icon, twist, dimmed type', () => {
    const {pane, node} = setup()
    mountWith(pane, 'a', node)
    const crate = rowFor(node, 'Crate')
    expect(crate.querySelector('.bs3-ic svg')).not.toBeNull()
    expect(crate.querySelector('.bs3-tw svg path')?.getAttribute('d')).toBe(
      'm4 6 4 4 4-4',
    )
    expect(crate.querySelector('.bs3-end .bs3-type')?.textContent).toBe('Mesh')
    const group = rowFor(node, 'Group')
    expect(group.style.getPropertyValue('--depth')).toBe('1')
    expect(crate.style.getPropertyValue('--depth')).toBe('2')
  })

  it('brings the view and the search query back after a remount', () => {
    const {pane, node} = setup()
    const handle = createPaneHandle(pane.definition)
    const unmount = mountWith(pane, 'a', node, handle)
    // Nothing changed yet, so nothing is saved.
    expect(handle.setState).not.toHaveBeenCalled()
    const input = node.querySelector('input')!
    input.value = 'crate'
    input.dispatchEvent(new Event('input'))
    node.querySelector<HTMLButtonElement>('[data-view=textures]')!.click()
    expect(handle.state).toEqual({
      view: 'textures',
      query: 'crate',
      detailsHeight: null,
    })
    unmount()

    mountWith(pane, 'a', node, handle)
    expect(node.querySelector('input')!.value).toBe('crate')
    expect(node.querySelector('.bs3-mark')?.textContent).toBe('Crate')
    expect(
      node.querySelector('[data-view=textures]')?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(node.querySelector('.bs3-texlist')?.closest('[hidden]')).toBeNull()
  })

  it('counts objects and textures on the view tabs', () => {
    const {pane, node, mesh} = setup()
    mountWith(pane, 'a', node)
    const counts = () =>
      Array.from(node.querySelectorAll('.bs3-count'), (c) => c.textContent)
    expect(counts()).toEqual(['2', '0 · 0 B'])
    ;(mesh.material as MeshBasicMaterial).map = new DataTexture(
      new Uint8Array(512 * 512 * 4),
      512,
      512,
    )
    jest.advanceTimersByTime(600)
    expect(counts()[1]).toBe('1 · 1.0 MB')
  })

  it('resizes the details with the keyboard and remembers the height', () => {
    const {pane, node, mesh, selection} = setup()
    const handle = createPaneHandle(pane.definition)
    const unmount = mountWith(pane, 'a', node, handle)
    const resizer = node.querySelector<HTMLElement>('[role=separator]')!
    expect(resizer.hidden).toBe(true)
    selection.setInspectedObject(mesh)
    expect(resizer.hidden).toBe(false)
    resizer.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowUp'}))
    expect(handle.state.detailsHeight).toBe(80)
    unmount()

    mountWith(pane, 'a', node, handle)
    const details = node.querySelector<HTMLElement>('.bs3-details')!
    expect(details.style.getPropertyValue('--bs3-details-h')).toBe('80px')
    node
      .querySelector('[role=separator]')!
      .dispatchEvent(new MouseEvent('dblclick'))
    expect(handle.state.detailsHeight).toBeNull()
    expect(details.dataset.sized).toBeUndefined()
  })

  it('switches between the objects and textures views', () => {
    const {pane, node} = setup()
    mountWith(pane, 'a', node)
    const buttons = node.querySelectorAll<HTMLButtonElement>('[data-view]')
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true')
    buttons[1].click()
    expect(
      node.querySelector<HTMLElement>('[role=tree]')!.closest('[hidden]'),
    ).not.toBeNull()
    expect(node.textContent).toContain('No textures in this scene.')
    buttons[0].click()
    expect(node.querySelector('[role=tree]')!.closest('[hidden]')).toBeNull()
  })

  it('lists shader errors, marks the row and notifies once per material', () => {
    const {pane, node, mesh, renderer} = setup()
    const notify = jest.fn()
    ;(globalThis as Record<string, unknown>).__BackstageJS_Notifications = {
      notify: {error: notify},
    }
    const program = {}
    const material = mesh.material as MeshBasicMaterial
    ;(renderer as Record<string, unknown>).properties = {
      get: () => ({currentProgram: {program}}),
    }
    const gl = {
      COMPILE_STATUS: 1,
      getShaderParameter: () => false,
      getShaderInfoLog: () => 'ERROR: 0:2: oops',
      getShaderSource: () => 'a\nb\nc',
      getProgramInfoLog: () => '',
      getError: () => 0,
    }
    mountWith(pane, 'a', node)
    const handler = (renderer.debug as {onShaderError?: Function})
      .onShaderError!
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    handler(gl, program, {}, {})
    handler(gl, program, {}, {})
    log.mockRestore()
    expect(notify).toHaveBeenCalledTimes(1)
    expect(pane.getShaderErrors()[0]).toMatchObject({
      materialUuid: material.uuid,
      stage: 'vertex',
      errorLines: [2],
    })
    jest.advanceTimersByTime(500)
    expect(node.querySelector('.bs3-errbar')?.textContent).toContain(
      'shader error',
    )
    expect(
      rowFor(node, 'Crate').querySelector('.bs3-dot[data-error]'),
    ).not.toBeNull()
    pane.dispose()
    expect(
      (renderer.debug as {onShaderError?: unknown}).onShaderError,
    ).toBeNull()
    delete (globalThis as Record<string, unknown>).__BackstageJS_Notifications
  })
})
