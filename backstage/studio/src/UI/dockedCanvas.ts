import type {IDockedViewport} from './dockedViewport'
import {onDockedResize as onDockedResizeDefault} from './dockedViewport'

type DockRect = IDockedViewport

export type FitDockedCanvasOptions = {
  /** Element that sits over the canvas and receives events; fitted like the canvas. */
  overlay?: HTMLElement
  /**
   * Called after layout with the canvas's CSS size (`clientWidth` /
   * `clientHeight`) while docked, and once after undocking, whenever it
   * differs from the last reported size.
   */
  onResize?: (size: {width: number; height: number}) => void
}

export type FitKind = 'fixed' | 'width' | 'height'

export const DOCK_FIT_ATTRIBUTE = 'data-backstage-dock-fit'
export const DOCK_STYLE_ID = 'backstage-dock-fit'

// Same variables Studio sets on <html> while docked (px values).
export const DOCK_FIT_CSS = `
[${DOCK_FIT_ATTRIBUTE}~="fixed"] {
  position: fixed !important;
  left: var(--backstage-dock-left) !important;
  top: var(--backstage-dock-top) !important;
  width: var(--backstage-dock-width) !important;
  height: var(--backstage-dock-height) !important;
  right: auto !important;
  bottom: auto !important;
  max-width: none !important;
  max-height: none !important;
}
[${DOCK_FIT_ATTRIBUTE}~="width"] {
  width: var(--backstage-dock-width) !important;
  max-width: none !important;
}
[${DOCK_FIT_ATTRIBUTE}~="height"] {
  height: var(--backstage-dock-height) !important;
  max-height: none !important;
}
`

const TOLERANCE = 2

/**
 * Walk from `start` up to (not including) <body> and decide which ancestors
 * still lay out against the whole window although the page is docked:
 * window-covering `position: fixed` boxes, and boxes as wide / tall as the window.
 */
export function measureDockFit(
  start: Element,
  dock: DockRect,
  win: Window = window,
): Array<{element: Element; kinds: FitKind[]}> {
  const result: Array<{element: Element; kinds: FitKind[]}> = []
  const innerWidth = win.innerWidth
  const innerHeight = win.innerHeight
  const widthNarrower = dock.width < innerWidth - TOLERANCE
  const heightShorter = dock.height < innerHeight - TOLERANCE

  let current: Element | null = start
  while (current && current !== current.ownerDocument.body) {
    if (current === current.ownerDocument.documentElement) break
    const rect = current.getBoundingClientRect()
    const style = win.getComputedStyle(current)

    const coversWindow =
      Math.abs(rect.left) <= TOLERANCE &&
      Math.abs(rect.top) <= TOLERANCE &&
      Math.abs(rect.right - innerWidth) <= TOLERANCE &&
      Math.abs(rect.bottom - innerHeight) <= TOLERANCE

    if (style.position === 'fixed' && coversWindow) {
      result.push({element: current, kinds: ['fixed']})
    } else {
      const kinds: FitKind[] = []
      if (widthNarrower && Math.abs(rect.width - innerWidth) <= TOLERANCE) {
        kinds.push('width')
      }
      if (heightShorter && Math.abs(rect.height - innerHeight) <= TOLERANCE) {
        kinds.push('height')
      }
      if (kinds.length) result.push({element: current, kinds})
    }
    current = current.parentElement
  }
  return result
}

/** Test seams. */
export type DockedCanvasDeps = {
  onDockedResize?: (listener: (rect: DockRect | null) => void) => () => void
  requestFrame?: (callback: () => void) => unknown
}

type Entry = {
  canvas: HTMLCanvasElement
  options: FitDockedCanvasOptions
  lastSize: {width: number; height: number} | null
}

/** State shared by every canvas fitted in one document. */
type Shared = {
  entries: Set<Entry>
  rect: DockRect | null
  everDocked: boolean
  styleEl: HTMLStyleElement | null
  dispatching: boolean
  applyScheduled: boolean
  fitScheduled: boolean
  unsubscribe: () => void
  removeWindowListener: () => void
  scheduleApply: () => void
  removeMarks: () => void
}

const sharedByDoc = new WeakMap<Document, Shared>()

const defaultRequestFrame = (cb: () => void) =>
  typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(cb)
    : setTimeout(cb, 16)

function createShared(doc: Document, deps: DockedCanvasDeps): Shared {
  const requestFrame = deps.requestFrame ?? defaultRequestFrame
  const onDockedResize = deps.onDockedResize ?? onDockedResizeDefault

  const removeMarks = () => {
    doc
      .querySelectorAll(`[${DOCK_FIT_ATTRIBUTE}]`)
      .forEach((el) => el.removeAttribute(DOCK_FIT_ATTRIBUTE))
    shared.styleEl?.remove()
    shared.styleEl = null
  }

  const applyMarks = (dock: DockRect) => {
    const marks = new Map<Element, Set<FitKind>>()
    for (const {canvas, options} of shared.entries) {
      for (const root of new Set<HTMLElement>(
        [canvas, options.overlay].filter((el): el is HTMLElement => !!el),
      )) {
        for (const {element, kinds} of measureDockFit(
          root,
          dock,
          doc.defaultView!,
        )) {
          const set = marks.get(element) ?? new Set<FitKind>()
          kinds.forEach((kind) => set.add(kind))
          marks.set(element, set)
        }
      }
    }
    if (marks.size === 0) return
    const styleEl = doc.createElement('style')
    styleEl.id = DOCK_STYLE_ID
    styleEl.textContent = DOCK_FIT_CSS
    doc.head.appendChild(styleEl)
    shared.styleEl = styleEl
    for (const [element, kinds] of marks) {
      element.setAttribute(DOCK_FIT_ATTRIBUTE, [...kinds].join(' '))
    }
  }

  const report = () => {
    shared.fitScheduled = false
    for (const entry of [...shared.entries]) {
      const {canvas, options} = entry
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (width <= 0 || height <= 0) continue
      const last = entry.lastSize
      if (last && last.width === width && last.height === height) continue
      entry.lastSize = {width, height}
      options.onResize?.({width, height})
    }
  }

  const scheduleFit = () => {
    if (shared.fitScheduled) return
    shared.fitScheduled = true
    requestFrame(report)
  }

  const dispatchResize = () => {
    if (shared.dispatching) return
    shared.dispatching = true
    try {
      doc.defaultView?.dispatchEvent(new Event('resize'))
    } finally {
      shared.dispatching = false
    }
  }

  const apply = () => {
    shared.applyScheduled = false
    if (shared.entries.size === 0) return
    // Remove first so measurement sees the app's own layout, not our marks.
    removeMarks()
    if (shared.rect) applyMarks(shared.rect)
    dispatchResize()
    scheduleFit()
  }

  const scheduleApply = () => {
    if (shared.applyScheduled) return
    shared.applyScheduled = true
    requestFrame(apply)
  }

  const onWindowResize = () => {
    if (shared.dispatching || !shared.rect) return
    scheduleFit()
  }
  doc.defaultView?.addEventListener('resize', onWindowResize)

  const shared: Shared = {
    entries: new Set(),
    rect: null,
    everDocked: false,
    styleEl: null,
    dispatching: false,
    applyScheduled: false,
    fitScheduled: false,
    unsubscribe: () => {},
    removeWindowListener: () => {
      doc.defaultView?.removeEventListener('resize', onWindowResize)
    },
    scheduleApply,
    removeMarks,
  }
  shared.unsubscribe = onDockedResize((next) => {
    if (next === null && !shared.everDocked) return
    if (next !== null) shared.everDocked = true
    shared.rect = next
    scheduleApply()
  })
  return shared
}

/**
 * Keeps a canvas matching the docked viewport for apps whose canvas is
 * `position: fixed`, sized with 100vw/100vh, or sized from `window.innerWidth`.
 * Works with any canvas (WebGL, 2D, a library's renderer).
 *
 * Does nothing until Studio docks. Several canvases can be fitted at once.
 * Returns a disposer that removes everything it added.
 *
 * @param canvas - The canvas to keep matching the docked viewport.
 * @param options - `overlay`: An element over the canvas that receives events;
 * fitted like the canvas.
 * `onResize`: Called with the canvas's CSS size once layout has
 * settled. Resize your renderer here: this function never touches
 * `canvas.width` or `canvas.height`.
 *
 * @example
 * ```ts
 * const stop = studio.ui.fitDockedCanvas(canvas, {
 *   onResize({width, height}) {
 *     canvas.width = width * devicePixelRatio
 *     canvas.height = height * devicePixelRatio
 *   },
 * })
 * ```
 */
export function fitDockedCanvas(
  canvas: HTMLCanvasElement,
  options: FitDockedCanvasOptions = {},
  deps: DockedCanvasDeps = {},
): () => void {
  const doc = canvas.ownerDocument
  let shared = sharedByDoc.get(doc)
  if (!shared) {
    shared = createShared(doc, deps)
    sharedByDoc.set(doc, shared)
  }
  const state = shared
  const entry: Entry = {canvas, options, lastSize: null}
  state.entries.add(entry)
  // A canvas added while already docked needs the marks too.
  if (state.rect) state.scheduleApply()

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    state.entries.delete(entry)
    if (state.entries.size === 0) {
      state.unsubscribe()
      state.removeWindowListener()
      state.removeMarks()
      sharedByDoc.delete(doc)
    } else if (state.rect) {
      // Rebuild marks (and style) for the canvases that remain.
      state.scheduleApply()
    }
  }
}
