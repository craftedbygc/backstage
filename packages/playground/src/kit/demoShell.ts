import {isEmbed} from './embed'
import {addCss, demoCss} from './kitCss'

/**
 * The part of Studio the shell needs. Passed in rather than imported, so the
 * same kit serves `studio` and `studio-lite` demos.
 */
type StudioLike = {
  ui: {
    readonly isHidden: boolean
    readonly isDocked: boolean
    hide(): void
    restore(): void
  }
}

export type DemoShellOptions = {
  /** Leave it out on a page that hasn't loaded Studio. */
  studio?: StudioLike
  title: string
  /** One or two sentences: what to try. May contain inline HTML. */
  description: string
  /** `false` for demos without a sequencer (Backstage Lite). */
  sequencer?: boolean
  /** `false` for demos without an outline, which `layout: 'single-pane'` hides. */
  outline?: boolean
  /** The demo's content, in {@link DemoShell.stage}. */
  markup?: string
  /** What fills the page behind it, in {@link DemoShell.page}. */
  backdrop?: string
  /** Styles for this demo only. */
  css?: string
  /**
   * The page always fills the window behind Studio. This is how far
   * {@link DemoShell.freeArea} reaches under the floating panels: 0 keeps to
   * the gap between them, 1 is the whole page.
   */
  breakout?: number
  /** Puts this canvas behind the content, over the whole page. */
  canvas?: HTMLCanvasElement
}

export type DemoShell = {
  root: HTMLElement
  /** The whole page, behind Studio. */
  page: HTMLElement
  /**
   * For what has to stay readable next to Studio: the gap between its floating
   * panels, or the whole page when it is docked or hidden. It is a size
   * container, so content can use `cqw` and `cqh` to fill it.
   */
  stage: HTMLElement
  /** The box to centre and fit the picture in, in CSS pixels from the page’s top left. */
  freeArea(): {x: number; y: number; width: number; height: number}
  /**
   * A box with a fixed design size, centred on the free area and scaled to fit
   * it, for demos that position things in pixels. Divide pointer deltas by
   * `scale()`. In an area taller than wide it takes the `portrait` size, and
   * has `data-portrait` for the CSS.
   */
  addFrame(
    width: number,
    height: number,
    opts?: {
      maxScale?: number
      portrait?: {width: number; height: number}
    },
  ): {element: HTMLElement; scale: () => number}
  setDescription(html: string): void
  addAction(
    label: string,
    onClick: (button: HTMLButtonElement) => void,
    opts?: {primary?: boolean},
  ): HTMLButtonElement
}

/** Room Studio's floating panels take at their default size and position. */
const FLOATING = {top: 60, left: 262, right: 352, bottom: '41%'}

/** Below this width there is no useful gap between the panels. */
const MIN_WIDTH_FOR_INSETS = 1100

export function mountDemoShell(opts: DemoShellOptions): DemoShell {
  addCss(demoCss + (opts.css ?? ''))

  const el = (tag: string, className: string, parent?: HTMLElement) => {
    const node = document.createElement(tag)
    node.className = className
    parent?.appendChild(node)
    return node
  }

  const root = el('div', 'pg-shell', document.body)
  root.toggleAttribute('data-embed', isEmbed)
  root.style.setProperty('--pg-breakout', String(opts.breakout ?? 0.5))
  const page = el('div', 'pg-page', root)
  if (opts.canvas) page.appendChild(opts.canvas)
  if (opts.backdrop) page.insertAdjacentHTML('beforeend', opts.backdrop)
  // Canvas demos measure it; `addFrame()` puts DOM in it.
  const area = el('div', 'pg-breakout', page)
  const stage = el('main', 'pg-stage', root)
  if (opts.markup) stage.innerHTML = opts.markup

  const caption = el('header', 'pg-caption', root)
  const back = document.createElement('a')
  back.className = 'pg-back'
  back.href = import.meta.env.BASE_URL
  back.setAttribute('aria-label', 'All demos')
  back.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 3.5 5 8l4.5 4.5"/></svg>'
  caption.appendChild(back)
  const text = el('div', 'pg-caption-text', caption)
  el('h1', '', text).textContent = opts.title
  const description = el('p', '', text)
  description.innerHTML = opts.description
  const actions = el('div', 'pg-actions', caption)

  const addAction: DemoShell['addAction'] = (
    label,
    onClick,
    {primary} = {},
  ) => {
    const button = document.createElement('button')
    button.className = 'pg-btn'
    button.textContent = label
    if (primary) button.dataset.primary = ''
    button.addEventListener('click', () => onClick(button))
    actions.insertBefore(button, studioToggle)
    return button
  }

  // See the page the way its visitors do.
  const ui = opts.studio?.ui
  let studioToggle: HTMLButtonElement | null = null
  if (ui) {
    studioToggle = addAction('Hide Studio', () => {
      if (ui.isHidden) ui.restore()
      else ui.hide()
      update()
    })
  }

  // Studio has no event for being hidden, so look a few times a second.
  let last = ''
  const update = () => {
    const {isHidden, isDocked} = ui ?? {isHidden: true, isDocked: false}
    const on = !isHidden && !isDocked && innerWidth >= MIN_WIDTH_FOR_INSETS
    const key = `${on} ${isHidden}`
    if (key === last) return
    last = key
    root.toggleAttribute('data-studio-hidden', isHidden)
    if (studioToggle) {
      studioToggle.textContent = isHidden ? 'Show Studio' : 'Hide Studio'
    }
    const set = (name: string, value: string) =>
      document.documentElement.style.setProperty(name, on ? value : '0px')
    set('--pg-top', `${FLOATING.top}px`)
    set('--pg-left', opts.outline === false ? '0px' : `${FLOATING.left}px`)
    set('--pg-right', `${FLOATING.right}px`)
    set('--pg-bottom', opts.sequencer === false ? '0px' : FLOATING.bottom)
  }
  update()
  // After the first layout, so the page doesn't open by sliding into place.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => (root.dataset.ready = '')),
  )
  if (ui) setInterval(update, 200)

  return {
    root,
    page,
    stage,
    freeArea: () => ({
      x: area.offsetLeft,
      y: area.offsetTop,
      width: area.offsetWidth,
      height: area.offsetHeight,
    }),
    addFrame(width, height, {maxScale = 2, portrait} = {}) {
      const element = el('div', 'pg-frame', area)
      let scale = 1
      new ResizeObserver(() => {
        const {clientWidth, clientHeight} = area
        const isPortrait = !!portrait && clientHeight > clientWidth
        const size = isPortrait ? portrait : {width, height}
        element.toggleAttribute('data-portrait', isPortrait)
        element.style.width = `${size.width}px`
        element.style.height = `${size.height}px`
        scale = Math.min(
          clientWidth / size.width,
          clientHeight / size.height,
          maxScale,
        )
        scale = Math.max(scale, 0.05)
        element.style.setProperty('--pg-scale', String(scale))
      }).observe(area)
      return {element, scale: () => scale}
    },
    setDescription(html) {
      description.innerHTML = html
    },
    addAction,
  }
}
