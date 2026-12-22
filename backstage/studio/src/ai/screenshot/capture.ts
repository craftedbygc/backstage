/**
 * Takes a picture of the page from inside it, without a permission prompt:
 * canvases are read in the frame they are drawn in, and the HTML around them
 * is redrawn (`clonePage.ts`).
 */
import {
  clonePage,
  pageBackground,
  PageTooLargeError,
  parentOf,
} from './clonePage'
import type {PageClone, Region} from './clonePage'

/**
 * Longest picture, in base64 characters. It has to fit one relay message
 * (`RELAY_MAX_MESSAGE_LENGTH`) with the rest of the result.
 */
export const MAX_IMAGE_LENGTH = 400_000

const FRAME_TIMEOUT_MS = 2000
const FETCH_TIMEOUT_MS = 3000
/** How long to wait for a canvas that looks like it hasn't drawn yet. */
const MAX_CANVAS_FRAMES = 12
const MAX_CANVAS_WAIT_MS = 4000

export type CaptureErrorCode =
  | 'PAGE_NOT_VISIBLE'
  | 'NO_CANVAS'
  | 'CAPTURE_FAILED'

export class CaptureError extends Error {
  constructor(
    readonly code: CaptureErrorCode,
    message: string,
    readonly hint?: string,
  ) {
    super(message)
  }
}

export type CaptureOptions = {
  area: 'page' | 'canvas'
  /** Longest side of the picture in pixels. */
  maxSize: number
  /** Studio's own elements. */
  isExcluded: (el: Element) => boolean
  /** The part of the window the page has, e.g. beside docked panels. */
  region: Region
  /** Asks a page that only draws on changes to draw again. */
  nudge?: () => void
}

export type Capture = {
  image: {data: string; mimeType: string}
  width: number
  height: number
  /** Things on the page the picture doesn't show. */
  notCaptured: string[]
  /** Things the picture shows that may not be what they seem. */
  warnings: string[]
}

type Still = {
  el: HTMLCanvasElement
  rect: DOMRect
  picture?: HTMLCanvasElement
  state: 'drawn' | 'empty' | 'flat' | 'unreadable'
  colour?: string
}

/**
 * Runs `fn` in the next frame, after every animation frame callback and before
 * the browser presents the frame. A WebGL or WebGPU canvas can be read then:
 * once presented, its buffer is gone (unless it has `preserveDrawingBuffer`).
 * A resize observer reports a newly observed element at exactly that point.
 */
export function atEndOfFrame<T>(fn: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let observer: ResizeObserver | undefined
    let request = 0
    const timer = setTimeout(() => {
      cancelAnimationFrame(request)
      observer?.disconnect()
      reject(
        new CaptureError(
          'PAGE_NOT_VISIBLE',
          'The browser is not drawing the page, so there is nothing to capture',
          'Its tab or window is hidden, minimised or covered. Ask the person to bring it into view, then try again.',
        ),
      )
    }, FRAME_TIMEOUT_MS)
    request = requestAnimationFrame(() => {
      observer = new ResizeObserver(() => {
        observer!.disconnect()
        clearTimeout(timer)
        try {
          resolve(fn())
        } catch (err) {
          reject(err)
        }
      })
      observer.observe(document.documentElement)
    })
  })
}

const makeCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function overlap(a: Region, b: Region): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** The page's canvases that show in the region. */
function findCanvases(opts: CaptureOptions): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = []
  const isShown = (canvas: Element) => {
    if (getComputedStyle(canvas).visibility === 'hidden') return false
    for (let el: Element | null = canvas; el; el = parentOf(el)) {
      if (opts.isExcluded(el) || getComputedStyle(el).opacity === '0') {
        return false
      }
    }
    return true
  }
  const visit = (root: ParentNode) => {
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (el.shadowRoot && !opts.isExcluded(el)) visit(el.shadowRoot)
      if (
        el instanceof HTMLCanvasElement &&
        overlap(el.getBoundingClientRect(), opts.region) > 0 &&
        isShown(el)
      ) {
        out.push(el)
      }
    }
  }
  visit(document)
  return out
}

/** Copies a canvas now, and says whether there was anything on it. */
function takeStill(el: HTMLCanvasElement, maxSide: number): Still {
  const rect = el.getBoundingClientRect()
  if (el.width === 0 || el.height === 0) return {el, rect, state: 'empty'}
  const scale = Math.min(1, maxSide / Math.max(el.width, el.height))
  const picture = makeCanvas(el.width * scale, el.height * scale)
  const sample = makeCanvas(48, 48)
  try {
    picture.getContext('2d')!.drawImage(el, 0, 0, picture.width, picture.height)
    const ctx = sample.getContext('2d', {willReadFrequently: true})!
    ctx.drawImage(picture, 0, 0, 48, 48)
    const {data} = ctx.getImageData(0, 0, 48, 48)
    return {el, rect, picture, ...describePixels(data)}
  } catch {
    // It holds something from another origin, so the browser won't let go.
    return {el, rect, state: 'unreadable'}
  }
}

export function describePixels(
  data: ArrayLike<number>,
): {state: 'drawn' | 'empty'} | {state: 'flat'; colour: string} {
  let empty = true
  let flat = true
  for (let i = 0; i < data.length; i++) {
    if (i % 4 === 3 && data[i] !== 0) empty = false
    if (data[i] !== data[i % 4]) flat = false
  }
  if (empty) return {state: 'empty'}
  if (!flat) return {state: 'drawn'}
  const alpha = Math.round((data[3] / 255) * 100) / 100
  return {
    state: 'flat',
    colour: `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`,
  }
}

type Report = Pick<Capture, 'notCaptured' | 'warnings'>

function reportStill({el, rect, state, colour}: Still, out: Report) {
  const size = `${Math.round(rect.width)}×${Math.round(rect.height)}`
  const canvas = `the ${size} canvas${el.id ? ` #${el.id}` : ''}`
  switch (state) {
    case 'unreadable':
      out.notCaptured.push(
        `${canvas}: it uses an image or video from another origin without CORS, so the browser doesn't allow reading it`,
      )
      return
    case 'empty':
      out.notCaptured.push(
        `${canvas}: it was empty. Either nothing is drawn on it, or the page didn't draw while it was being captured`,
      )
      return
    case 'drawn':
      return
    case 'flat':
      out.warnings.push(
        `${canvas} is one flat colour, ${colour}. That may be what it shows, or the page didn't draw while it was being captured`,
      )
  }
}

/** Fetches files the page already uses, each once. */
function dataUrlFetcher() {
  const cache = new Map<string, Promise<string | undefined>>()
  const load = async (url: string) => {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), FETCH_TIMEOUT_MS)
    try {
      const res = await fetch(url, {cache: 'force-cache', signal: abort.signal})
      if (!res.ok) return undefined
      const blob = await res.blob()
      return await new Promise<string | undefined>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => resolve(undefined)
        reader.readAsDataURL(blob)
      })
    } catch {
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }
  return (url: string) => {
    let p = cache.get(url)
    if (!p) cache.set(url, (p = load(url)))
    return p
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('the picture could not be decoded'))
    img.src = src
  })

/** Lowers the quality, then the size, until the picture fits the limit. */
export function encode(
  canvas: HTMLCanvasElement,
): Pick<Capture, 'image' | 'width' | 'height'> {
  let current = canvas
  for (;;) {
    for (const quality of [0.88, 0.75, 0.6]) {
      const url = current.toDataURL('image/jpeg', quality)
      const data = url.slice(url.indexOf(',') + 1)
      if (data.length <= MAX_IMAGE_LENGTH || current.width <= 64) {
        return {
          image: {data, mimeType: 'image/jpeg'},
          width: current.width,
          height: current.height,
        }
      }
    }
    const smaller = makeCanvas(current.width * 0.75, current.height * 0.75)
    smaller
      .getContext('2d')!
      .drawImage(current, 0, 0, smaller.width, smaller.height)
    current = smaller
  }
}

/** A canvas filled with the page's own background. */
function makePicture(width: number, height: number) {
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = pageBackground()
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return {canvas, ctx}
}

export async function capture(opts: CaptureOptions): Promise<Capture> {
  const {region} = opts
  let stills: Still[] = []
  let clone: PageClone | undefined
  let cloneError: unknown
  const startedAt = performance.now()

  for (let frame = 1; ; frame++) {
    const done = await atEndOfFrame(() => {
      stills = findCanvases(opts).map((el) => takeStill(el, opts.maxSize))
      const waiting = stills.some(
        (s) => s.state === 'empty' || s.state === 'flat',
      )
      const waited = performance.now() - startedAt
      if (waiting && frame < MAX_CANVAS_FRAMES && waited < MAX_CANVAS_WAIT_MS) {
        return false
      }
      if (opts.area === 'canvas') return true
      // In the same frame as the stills, so both show the same moment.
      try {
        clone = clonePage({
          region,
          isExcluded: opts.isExcluded,
          fetchDataUrl: dataUrlFetcher(),
          canvasStill: (el) =>
            stills.find((s) => s.el === el)?.picture?.toDataURL(),
        })
      } catch (err) {
        cloneError = err
      }
      return true
    })
    if (done) break
    if (frame === 3) opts.nudge?.()
  }

  if (opts.area === 'canvas') return captureMainCanvas(stills, region)

  const report: Report = {notCaptured: [], warnings: []}
  for (const s of stills) reportStill(s, report)
  const scale = Math.min(
    window.devicePixelRatio || 1,
    opts.maxSize / Math.max(region.width, region.height),
  )
  const {canvas, ctx} = makePicture(region.width * scale, region.height * scale)
  try {
    if (!clone) throw cloneError
    const svg = await clone.finish(canvas)
    const img = await loadImage(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    )
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    // Throws in browsers that don't let a page read redrawn HTML.
    const encoded = encode(canvas)
    report.notCaptured.push(...clone.missing)
    report.warnings.push(...clone.doubtful)
    return {...encoded, ...report}
  } catch (err) {
    const why =
      err instanceof PageTooLargeError
        ? err.message
        : `This browser or page doesn't allow it: ${
            err instanceof Error ? err.message : String(err)
          }`
    const readable = stills.filter((s) => s.picture && s.state !== 'empty')
    if (readable.length === 0) {
      throw new CaptureError(
        'CAPTURE_FAILED',
        `The page's HTML could not be drawn. ${why}`,
      )
    }
    // The canvases alone are still worth seeing, said for what they are.
    const only = makePicture(canvas.width, canvas.height)
    for (const {rect, picture} of readable) {
      only.ctx.drawImage(
        picture!,
        (rect.x - region.x) * scale,
        (rect.y - region.y) * scale,
        rect.width * scale,
        rect.height * scale,
      )
    }
    report.notCaptured.push(
      `all of the page's HTML, so this shows its canvases only. ${why}`,
    )
    return {...encode(only.canvas), ...report}
  }
}

function captureMainCanvas(stills: Still[], region: Region): Capture {
  const main = [...stills].sort(
    (a, b) => overlap(b.rect, region) - overlap(a.rect, region),
  )[0]
  if (!main) {
    throw new CaptureError(
      'NO_CANVAS',
      'There is no canvas in view on this page',
      'Use area "page" to see its HTML.',
    )
  }
  const report: Report = {notCaptured: [], warnings: []}
  reportStill(main, report)
  if (!main.picture || main.state === 'empty') {
    throw new CaptureError(
      'CAPTURE_FAILED',
      `Could not capture ${report.notCaptured[0]}`,
    )
  }
  const {canvas, ctx} = makePicture(main.picture.width, main.picture.height)
  ctx.drawImage(main.picture, 0, 0)
  return {...encode(canvas), ...report}
}
