/*
 * @jest-environment jsdom
 */
import {
  DOCK_FIT_ATTRIBUTE,
  DOCK_STYLE_ID,
  fitDockedCanvas,
  measureDockFit,
} from './dockedCanvas'
import type {IDockedViewport} from './dockedViewport'

type DockRect = IDockedViewport

const WINDOW = {width: 1000, height: 800}
const DOCK: DockRect = {top: 0, left: 200, width: 600, height: 700}

type Box = {left: number; top: number; width: number; height: number}
const boxes = new Map<Element, Box>()
const positions = new Map<Element, string>()

function layout(el: Element, box: Box, position = 'static') {
  boxes.set(el, box)
  positions.set(el, position)
}

beforeEach(() => {
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  boxes.clear()
  positions.clear()
  Object.defineProperty(window, 'innerWidth', {
    value: WINDOW.width,
    configurable: true,
  })
  Object.defineProperty(window, 'innerHeight', {
    value: WINDOW.height,
    configurable: true,
  })
  jest
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      const b = boxes.get(this) ?? {left: 0, top: 0, width: 0, height: 0}
      return {
        ...b,
        x: b.left,
        y: b.top,
        right: b.left + b.width,
        bottom: b.top + b.height,
        toJSON() {},
      } as DOMRect
    })
  jest
    .spyOn(window, 'getComputedStyle')
    .mockImplementation(
      (el: Element) =>
        ({position: positions.get(el) ?? 'static'}) as CSSStyleDeclaration,
    )
})

afterEach(() => jest.restoreAllMocks())

const full: Box = {left: 0, top: 0, width: WINDOW.width, height: WINDOW.height}

describe('measureDockFit', () => {
  it('marks a window-covering fixed element as fixed', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    layout(canvas, full, 'fixed')
    const result = measureDockFit(canvas, DOCK)
    expect(result).toEqual([{element: canvas, kinds: ['fixed']}])
  })

  it('marks 100vw / 100vh sized ancestors by axis, not body', () => {
    const wrapper = document.createElement('div')
    const canvas = document.createElement('canvas')
    wrapper.append(canvas)
    document.body.append(wrapper)
    layout(wrapper, {left: 0, top: 0, width: WINDOW.width, height: 300})
    layout(canvas, {left: 0, top: 0, width: 400, height: WINDOW.height})
    const result = measureDockFit(canvas, DOCK)
    expect(result).toEqual([
      {element: canvas, kinds: ['height']},
      {element: wrapper, kinds: ['width']},
    ])
  })

  it('marks nothing for elements already sized to the dock', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    layout(canvas, {left: 200, top: 0, width: 600, height: 700})
    expect(measureDockFit(canvas, DOCK)).toEqual([])
  })

  it('ignores an axis where the dock is not smaller', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    layout(canvas, full)
    const result = measureDockFit(canvas, {...DOCK, height: WINDOW.height})
    expect(result).toEqual([{element: canvas, kinds: ['width']}])
  })
})

describe('fitDockedCanvas', () => {
  let listener: ((rect: DockRect | null) => void) | undefined
  let unsubscribe: jest.Mock
  let frames: Array<() => void>
  let currentRect: DockRect | null
  let canvases: HTMLCanvasElement[]

  const disposers: Array<() => void> = []
  const fit = (
    canvas: HTMLCanvasElement,
    options: Parameters<typeof fitDockedCanvas>[1],
  ) => {
    const dispose = fitDockedCanvas(canvas, options, deps())
    disposers.push(dispose)
    return dispose
  }

  const deps = () => ({
    onDockedResize(l: (rect: DockRect | null) => void) {
      listener = l
      return unsubscribe
    },
    requestFrame: (cb: () => void) => frames.push(cb),
  })

  afterEach(() => {
    // Shared per-document state must not leak between tests.
    disposers.splice(0).forEach((dispose) => dispose())
  })

  beforeEach(() => {
    listener = undefined
    unsubscribe = jest.fn()
    frames = []
    currentRect = null
    canvases = []
  })

  function makeCanvas() {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    layout(canvas, full, 'fixed')
    canvases.push(canvas)
    return canvas
  }

  // The app's layout follows the marks, like the real CSS would: it changes
  // between the apply frame and the fit frame.
  const flush = () => {
    let first = true
    while (frames.length) {
      frames.shift()!()
      if (first) {
        for (const canvas of canvases) {
          const r = currentRect ?? {
            left: 0,
            top: 0,
            width: WINDOW.width,
            height: WINDOW.height,
          }
          layout(canvas, r, 'fixed')
          Object.defineProperty(canvas, 'clientWidth', {
            value: r.width,
            configurable: true,
          })
          Object.defineProperty(canvas, 'clientHeight', {
            value: r.height,
            configurable: true,
          })
        }
      }
      first = false
    }
  }
  const dock = (rect: DockRect | null) => {
    currentRect = rect
    listener!(rect)
  }

  it('does nothing before the first dock', () => {
    const canvas = makeCanvas()
    const onResize = jest.fn()
    fit(canvas, {onResize})
    dock(null)
    flush()
    expect(onResize).not.toHaveBeenCalled()
    expect(canvas.hasAttribute(DOCK_FIT_ATTRIBUTE)).toBe(false)
  })

  it('marks the canvas, reports its size, then undocks cleanly', () => {
    const resize = jest.fn()
    window.addEventListener('resize', resize)
    const canvas = makeCanvas()
    const onResize = jest.fn()
    fit(canvas, {onResize})

    dock(DOCK)
    flush()
    expect(canvas.getAttribute(DOCK_FIT_ATTRIBUTE)).toBe('fixed')
    expect(document.getElementById(DOCK_STYLE_ID)).not.toBeNull()
    expect(resize).toHaveBeenCalledTimes(1)
    expect(onResize).toHaveBeenCalledTimes(1)
    expect(onResize).toHaveBeenLastCalledWith({width: 600, height: 700})

    dock(null)
    flush()
    expect(canvas.hasAttribute(DOCK_FIT_ATTRIBUTE)).toBe(false)
    expect(document.getElementById(DOCK_STYLE_ID)).toBeNull()
    expect(resize).toHaveBeenCalledTimes(2)
    expect(onResize).toHaveBeenLastCalledWith({
      width: WINDOW.width,
      height: WINDOW.height,
    })
    window.removeEventListener('resize', resize)
  })

  it('does not touch canvas.width or canvas.height', () => {
    const canvas = makeCanvas()
    canvas.width = 123
    canvas.height = 45
    fit(canvas, {})
    dock(DOCK)
    flush()
    expect(canvas.width).toBe(123)
    expect(canvas.height).toBe(45)
  })

  it('reports again only when the size changes', () => {
    const canvas = makeCanvas()
    const onResize = jest.fn()
    fit(canvas, {onResize})
    dock(DOCK)
    flush()
    window.dispatchEvent(new Event('resize'))
    flush()
    expect(onResize).toHaveBeenCalledTimes(1)
    dock({...DOCK, width: 500})
    flush()
    expect(onResize).toHaveBeenCalledTimes(2)
    expect(onResize).toHaveBeenLastCalledWith({width: 500, height: 700})
  })

  it('marks the overlay and its ancestors too', () => {
    const canvas = makeCanvas()
    const overlay = document.createElement('div')
    document.body.append(overlay)
    layout(overlay, full, 'fixed')
    fit(canvas, {overlay})
    dock(DOCK)
    flush()
    expect(overlay.getAttribute(DOCK_FIT_ATTRIBUTE)).toBe('fixed')
  })

  it('removes its marks and subscription on dispose', () => {
    const canvas = makeCanvas()
    const dispose = fit(canvas, {})
    dock(DOCK)
    flush()
    dispose()
    expect(canvas.hasAttribute(DOCK_FIT_ATTRIBUTE)).toBe(false)
    expect(document.getElementById(DOCK_STYLE_ID)).toBeNull()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('keeps other canvases marked when one is disposed, with one resize per dock change', () => {
    const resize = jest.fn()
    window.addEventListener('resize', resize)
    const a = makeCanvas()
    const b = makeCanvas()
    const onResizeB = jest.fn()
    const disposeA = fit(a, {})
    fit(b, {onResize: onResizeB})

    dock(DOCK)
    flush()
    expect(resize).toHaveBeenCalledTimes(1)
    expect(a.getAttribute(DOCK_FIT_ATTRIBUTE)).toBe('fixed')
    expect(b.getAttribute(DOCK_FIT_ATTRIBUTE)).toBe('fixed')
    expect(onResizeB).toHaveBeenCalledTimes(1)

    disposeA()
    // Removing the marks puts the app's own layout back before it re-measures.
    layout(b, full, 'fixed')
    flush()
    expect(a.hasAttribute(DOCK_FIT_ATTRIBUTE)).toBe(false)
    expect(b.getAttribute(DOCK_FIT_ATTRIBUTE)).toBe('fixed')
    expect(document.getElementById(DOCK_STYLE_ID)).not.toBeNull()
    expect(unsubscribe).not.toHaveBeenCalled()
    window.removeEventListener('resize', resize)
  })
})
