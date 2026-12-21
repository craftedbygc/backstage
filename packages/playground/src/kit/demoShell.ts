import {addCss, demoCss} from './kitCss'

/**
 * The part of Studio the shell needs. Passed in rather than imported, so the
 * same kit serves `studio` and `studio-lite` demos.
 */
type StudioLike = {ui: {readonly isHidden: boolean; readonly isDocked: boolean}}

export type DemoShellOptions = {
  studio: StudioLike
  title: string
  /** One or two sentences: what to try. May contain inline HTML. */
  description: string
  /** `false` for demos without a sequencer (Backstage Lite). */
  sequencer?: boolean
  /**
   * Design size of {@link DemoShell.frame}. It is centred in the free area
   * and scaled down to fit, so demos can position things in fixed pixels.
   */
  frame?: {width: number; height: number}
  /** Styles for this demo only. */
  css?: string
  /** Puts this canvas behind the caption, over the whole page. */
  canvas?: HTMLCanvasElement
}

export type DemoShell = {
  /** The whole page, behind Studio. */
  root: HTMLElement
  /** The free area below the caption. */
  stage: HTMLElement
  /** Fixed-size, scaled to fit the stage. */
  frame: HTMLElement
  /** How much the frame is scaled. Divide pointer deltas by it. */
  readonly scale: number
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
  if (opts.canvas) {
    root.dataset.canvas = ''
    const holder = el('div', 'pg-canvas', root)
    holder.appendChild(opts.canvas)
  }

  const area = el('div', 'pg-area', root)
  const caption = el('header', 'pg-caption', area)
  const text = el('div', '', caption)
  const heading = el('h1', '', text)
  const back = document.createElement('a')
  back.href = import.meta.env.BASE_URL
  back.textContent = 'Playground'
  heading.append(back, opts.title)
  const description = el('p', '', text)
  description.innerHTML = opts.description
  const actions = el('div', 'pg-actions', caption)

  const stage = el('div', 'pg-stage', area)
  const frameSize = opts.frame ?? {width: 940, height: 380}
  const frame = el('div', 'pg-frame', stage)
  frame.style.width = `${frameSize.width}px`
  frame.style.height = `${frameSize.height}px`
  if (opts.canvas) frame.style.display = 'none'

  let scale = 1
  new ResizeObserver(() => {
    const {clientWidth, clientHeight} = stage
    scale = Math.min(
      clientWidth / frameSize.width,
      clientHeight / frameSize.height,
      1.6,
    )
    frame.style.setProperty('--pg-scale', String(Math.max(scale, 0.1)))
  }).observe(stage)

  // Studio has no event for being hidden, so look a few times a second.
  let last = ''
  const updateInsets = () => {
    const {isHidden, isDocked} = opts.studio.ui
    const on = !isHidden && !isDocked && innerWidth >= MIN_WIDTH_FOR_INSETS
    const key = `${on}`
    if (key === last) return
    last = key
    const set = (name: string, value: string) =>
      document.documentElement.style.setProperty(name, on ? value : '0px')
    set('--pg-top', `${FLOATING.top}px`)
    set('--pg-left', `${FLOATING.left}px`)
    set('--pg-right', `${FLOATING.right}px`)
    set('--pg-bottom', opts.sequencer === false ? '0px' : FLOATING.bottom)
  }
  updateInsets()
  setInterval(updateInsets, 200)

  return {
    root,
    stage,
    frame,
    get scale() {
      return scale
    },
    setDescription(html) {
      description.innerHTML = html
    },
    addAction(label, onClick, {primary} = {}) {
      const button = document.createElement('button')
      button.className = 'pg-btn'
      button.textContent = label
      if (primary) button.dataset.primary = ''
      button.addEventListener('click', () => onClick(button))
      actions.appendChild(button)
      return button
    },
  }
}
