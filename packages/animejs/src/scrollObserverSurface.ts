/**
 * The parts of an Anime.js `ScrollObserver` (from `onScroll()`) that Backstage
 * reads. The same on v4 and v5.
 */
export type AnimeScrollObserverLike = {
  id?: string | number
  /** Set by `refresh()`, one frame after creation: nothing below is measured before. */
  ready?: boolean
  /** `null` until the first refresh. */
  horizontal: boolean | null
  /** Scroll position (px along the axis) where the observer enters. */
  offsetStart: number
  /** Scroll position (px along the axis) where the observer leaves. */
  offsetEnd: number
  distance: number
  target: unknown
  /** The animation, timeline or WAAPI animation the observer drives, if any. */
  linked: unknown
  enter?: unknown
  leave?: unknown
  sync?: boolean
  syncEase?: unknown
  syncSmooth?: number | null
  container: {element: unknown; updateBounds?: () => void}
  updateBounds?: () => void
  onResize?: (observer: never) => unknown
}

/** What Backstage's scroll-trigger code reads (see `GsapScrollTriggerSurface` in `backstage/shared`). */
export type ScrollObserverSurface = {
  start: number
  end: number
  horizontal: boolean
  scroller: unknown
  trigger: unknown
  animation: unknown
  vars: Record<string, unknown>
}

const isMeasured = (observer: AnimeScrollObserverLike) =>
  !!observer.ready && observer.horizontal !== null && !!observer.target

const labelForContainer = (element: unknown): string => {
  const el = element as {id?: string; tagName?: string} | undefined
  if (typeof document !== 'undefined' && element === document.body) {
    return 'window'
  }
  if (el?.id) return `#${el.id}`
  return el?.tagName?.toLowerCase() ?? 'container'
}

const describeSync = (observer: AnimeScrollObserverLike): string => {
  if (!observer.sync) return 'false'
  if (observer.syncSmooth) return `smooth ${observer.syncSmooth}`
  return observer.syncEase ? 'ease' : 'true'
}

/**
 * A live view of an observer in the shape Backstage reads from a ScrollTrigger.
 * Every property is a getter, so a refresh after a resize shows up the next time
 * the layout is read. `start` and `end` are `NaN` until the observer is measured.
 */
export function createScrollObserverSurface(
  observer: AnimeScrollObserverLike,
): ScrollObserverSurface {
  return {
    get start() {
      return isMeasured(observer) ? observer.offsetStart : NaN
    },
    get end() {
      if (!isMeasured(observer)) return NaN
      return Math.max(observer.offsetEnd, observer.offsetStart)
    },
    get horizontal() {
      return observer.horizontal === true
    },
    get scroller() {
      return observer.container.element
    },
    get trigger() {
      return observer.target ?? undefined
    },
    get animation() {
      return observer.linked ?? undefined
    },
    get vars() {
      const vars: Record<string, unknown> = {}
      if (typeof observer.id === 'string') vars.id = observer.id
      if (isMeasured(observer)) {
        vars.axis = observer.horizontal ? 'x' : 'y'
        vars.enter = observer.enter
        vars.leave = observer.leave
      }
      vars.sync = describeSync(observer)
      vars.container = labelForContainer(observer.container.element)
      return vars
    },
  }
}

export const isScrollObserverMeasured = isMeasured
