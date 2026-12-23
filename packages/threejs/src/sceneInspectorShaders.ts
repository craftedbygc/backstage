import type {Camera, Material, Object3D, Scene} from 'three'
import type {Dom} from './sceneInspectorDom'
import {twistIcon} from './sceneInspectorIcons'
import {readShaderSources} from './shaderInspection'
import type {ShaderError, ShaderSources, ShaderStage} from './shaderInspection'
import type {ThreejsRenderer} from './types'

// The "Shaders" part of the inspector's details: compiled source per
// material (read only when opened), compile errors on top.

export type ShadersDeps = {
  dom: Dom
  renderer: ThreejsRenderer
  getScene: () => Scene
  getCamera?: () => Camera | null | undefined
  getErrors: () => ShaderError[]
  /** Section open state, kept across re-renders of the details. */
  openState: Set<string>
  setTimer: (fn: () => void, ms: number) => void
}

export function materialLabel(material: Material): string {
  return material.name ? `${material.type} “${material.name}”` : material.type
}

const STAGE_TITLES: Record<ShaderStage, string> = {
  vertex: 'Vertex shader failed to compile',
  fragment: 'Fragment shader failed to compile',
  program: 'Shader program failed to link',
}

/** A fold header: chevron + label, toggling `body`. */
function createFold(
  deps: ShadersDeps,
  key: string,
  label: string,
  body: HTMLElement,
  options: {defaultOpen: boolean; error?: boolean; onOpen?: () => void},
): HTMLButtonElement {
  const {el, icon} = deps.dom
  const stored = deps.openState.has(`${key}:open`)
    ? true
    : deps.openState.has(`${key}:closed`)
      ? false
      : options.defaultOpen
  const fold = el('button', 'bs3-fold')
  fold.type = 'button'
  const chev = el('span', 'bs3-chev')
  chev.append(icon(twistIcon))
  fold.append(chev, el('span', undefined, label))
  if (options.error) {
    const dot = el('span', 'bs3-dot')
    dot.dataset.error = ''
    dot.title = 'Shader error'
    fold.append(dot)
  }
  const set = (open: boolean, remember: boolean) => {
    fold.setAttribute('aria-expanded', String(open))
    body.hidden = !open
    if (remember) {
      deps.openState.delete(`${key}:open`)
      deps.openState.delete(`${key}:closed`)
      deps.openState.add(`${key}:${open ? 'open' : 'closed'}`)
    }
    if (open) options.onOpen?.()
  }
  fold.addEventListener('click', () =>
    set(fold.getAttribute('aria-expanded') !== 'true', true),
  )
  set(stored, false)
  return fold
}

function renderCode(
  deps: ShadersDeps,
  source: string,
  errorLines: ReadonlySet<number>,
): HTMLElement {
  const {el} = deps.dom
  const code = el('div', 'bs3-code')
  const inner = el('div', 'bs3-code-inner')
  const lines = source.split('\n')
  const rows = lines.map((text, index) => {
    const row = el('div', 'bs3-ln')
    if (errorLines.has(index + 1)) row.dataset.error = ''
    row.append(
      el('b', undefined, String(index + 1)),
      el('span', undefined, text),
    )
    return row
  })
  inner.append(...rows)
  code.append(inner)
  return code
}

function renderErrors(deps: ShadersDeps, errors: ShaderError[]): HTMLElement[] {
  const {el} = deps.dom
  return errors.map((error) => {
    const box = el('div', 'bs3-errlog')
    box.append(el('div', 'bs3-errlog-title', STAGE_TITLES[error.stage]))
    box.append(
      document.createTextNode(error.log || 'No error log was returned.'),
    )
    if (error.context.length) {
      const context = el('div', 'bs3-code')
      context.style.marginTop = '6px'
      const inner = el('div', 'bs3-code-inner')
      for (const line of error.context) {
        const row = el('div', 'bs3-ln')
        if (line.error) row.dataset.error = ''
        row.append(
          el('b', undefined, String(line.number)),
          el('span', undefined, line.text),
        )
        inner.append(row)
      }
      context.append(inner)
      box.append(context)
    }
    return box
  })
}

function renderMaterialBody(
  deps: ShadersDeps,
  object: Object3D,
  material: Material,
  errors: ShaderError[],
): {body: HTMLElement; load: () => void} {
  const {el, button} = deps.dom
  const body = el('div', 'bs3-shader')
  body.append(...renderErrors(deps, errors))

  const bar = el('div', 'bs3-shader-bar')
  const output = el('div')
  const status = el('div', 'bs3-note')
  body.append(bar, status, output)

  let stage: 'vertex' | 'fragment' = 'vertex'
  let sources: ShaderSources | null = null
  let requestId = 0
  const stageButtons = (['vertex', 'fragment'] as const).map((id) => {
    const b = button(id === 'vertex' ? 'Vertex' : 'Fragment', () => {
      stage = id
      show()
    })
    return {id, b}
  })
  const refresh = button('Refresh', () => void load())
  const copy = button('Copy', () => {
    if (sources?.status !== 'ok') return
    const label = copy.textContent
    navigator.clipboard
      .writeText(sources[stage])
      .then(() => (copy.textContent = 'Copied'))
      .catch(() => (copy.textContent = 'Copy failed'))
      .finally(() => deps.setTimer(() => (copy.textContent = label), 1200))
  })
  copy.dataset.last = ''
  bar.append(...stageButtons.map(({b}) => b), copy, refresh)
  bar.style.display = 'none'

  const show = () => {
    for (const {id, b} of stageButtons)
      b.setAttribute('aria-pressed', String(id === stage))
    output.replaceChildren()
    if (sources?.status !== 'ok') return
    const errorLines = new Set(
      errors.filter((e) => e.stage === stage).flatMap((e) => e.errorLines),
    )
    output.append(renderCode(deps, sources[stage], errorLines))
  }

  const load = async () => {
    const id = ++requestId
    status.textContent = 'Reading shader…'
    output.replaceChildren()
    bar.style.display = 'none'
    const result = await readShaderSources(deps.renderer, material, {
      object,
      scene: deps.getScene(),
      camera: deps.getCamera?.(),
    })
    if (id !== requestId) return
    sources = result
    if (result.status === 'ok') {
      status.textContent = ''
      bar.style.display = 'flex'
      show()
    } else if (result.status === 'not-compiled') {
      status.textContent = 'Not compiled yet: it hasn’t been drawn'
      bar.style.display = 'flex'
      for (const {b} of stageButtons) b.hidden = true
      copy.hidden = true
    } else {
      status.textContent = result.message
      bar.style.display = 'flex'
      for (const {b} of stageButtons) b.hidden = true
      copy.hidden = true
    }
    if (result.status === 'ok') {
      for (const {b} of stageButtons) b.hidden = false
      copy.hidden = false
    }
  }
  return {body, load}
}

/**
 * Appends the Shaders section for `object`'s materials to `parent`. Source is
 * read when a material's entry is opened (and on Refresh), never otherwise.
 */
export function renderShadersSection(
  parent: HTMLElement,
  deps: ShadersDeps,
  object: Object3D,
  materials: Material[],
): void {
  const {el} = deps.dom
  const errors = deps.getErrors()
  const errorsFor = (material: Material) =>
    errors.filter((e) => e.materialUuid && e.materialUuid === material.uuid)
  const anyError = materials.some((m) => errorsFor(m).length > 0)

  const section = el('div')
  const entries = el('div')
  const key = `${object.uuid}:shaders`
  const sectionFold = createFold(deps, key, 'Shaders', entries, {
    defaultOpen: anyError,
    error: anyError,
  })
  section.append(sectionFold, entries)

  const single = materials.length === 1
  materials.forEach((material, index) => {
    const materialKey = `${object.uuid}:shader:${index}`
    const {body, load} = renderMaterialBody(
      deps,
      object,
      material,
      errorsFor(material),
    )
    if (single) {
      entries.append(body)
      // Read the source when the section opens.
      sectionFold.addEventListener('click', () => {
        if (sectionFold.getAttribute('aria-expanded') === 'true') void load()
      })
      if (sectionFold.getAttribute('aria-expanded') === 'true') void load()
      return
    }
    const fold = createFold(deps, materialKey, materialLabel(material), body, {
      defaultOpen: errorsFor(material).length > 0,
      error: errorsFor(material).length > 0,
      onOpen: () => void load(),
    })
    fold.style.paddingLeft = '20px'
    entries.append(fold, body)
  })
  parent.append(section)
}
