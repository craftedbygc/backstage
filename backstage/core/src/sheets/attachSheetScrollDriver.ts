import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type {ISequence} from '@unseenco/backstage/sequences/BackstageSequence'
import {val} from '@unseenco/backstage/dataverse'
import {getRemotePageScrollMetrics} from '@unseenco/backstage-shared/sheets/remotePageScrollMetrics'

function getEffectiveSequence(sheet: ISheet): ISequence {
  const host = privateAPI(sheet)
  const variant = val(host.effectiveActiveSequenceVariantD)
  return host.getSequence(variant).publicApi
}

/**
 * Maps page scroll progress (0–1) to sequence position and back. Implement it to plug in a
 * custom scroller (see {@link createLenisScrollDriver}, {@link createElementScrollDriver}).
 *
 * @example
 * ```ts
 * import type {ScrollDriver} from '@unseenco/backstage'
 *
 * const driver: ScrollDriver = {
 *   getProgress: () => myScroller.progress,
 *   setProgress: (p) => myScroller.scrollToProgress(p),
 *   subscribe: (onChange) => myScroller.onScroll(() => onChange(myScroller.progress)),
 * }
 * ```
 */
export type ScrollDriver = {
  /** Current scroll progress, 0 (start) to 1 (end). */
  getProgress(): number
  /** Scrolls to `progress` (0–1) without echoing back through `subscribe`. */
  setProgress(progress: number): void
  /** Calls `onChange` with progress (0–1) when the user scrolls. Returns an unsubscribe function. */
  subscribe(onChange: (progress: number) => void): () => void
}

const sheetScrollDrivers = new WeakMap<ISheet, ScrollDriver>()

export type PageScrollDrivenSequencePositionListener = (
  sheet: ISheet,
  position: number,
) => void

const pageScrollDrivenSequencePositionListeners =
  new Set<PageScrollDrivenSequencePositionListener>()

/** Fires when page scroll updates `sequence.position` (not remote timeline sync). */
export function onPageScrollDrivenSequencePosition(
  listener: PageScrollDrivenSequencePositionListener,
): () => void {
  pageScrollDrivenSequencePositionListeners.add(listener)
  return () => {
    pageScrollDrivenSequencePositionListeners.delete(listener)
  }
}

function notifyPageScrollDrivenSequencePosition(
  sheet: ISheet,
  position: number,
): void {
  for (const listener of pageScrollDrivenSequencePositionListeners) {
    listener(sheet, position)
  }
}

export function getSheetScrollDriver(sheet: ISheet): ScrollDriver | undefined {
  return sheetScrollDrivers.get(sheet)
}

function rememberSheetScrollDriver(sheet: ISheet, driver: ScrollDriver): void {
  sheetScrollDrivers.set(sheet, driver)
}

function progressFromScrollPosition(position: number, max: number): number {
  if (max <= 0) return 0
  if (position <= 0) return 0
  if (position >= max - 1) return 1
  return position / max
}

function getNativeDocumentScrollingElement(): HTMLElement {
  return (document.scrollingElement ?? document.documentElement) as HTMLElement
}

function addNativeDocumentScrollListener(handler: () => void): () => void {
  document.addEventListener('scroll', handler, {passive: true, capture: true})
  return () => document.removeEventListener('scroll', handler, {capture: true})
}

function createScrollDriverFromElement(
  getMaxScroll: () => number,
  getScrollPos: () => number,
  setScrollPos: (y: number) => void,
  addScrollListener: (handler: () => void) => () => void,
): ScrollDriver {
  let suppressScrollEvents = false
  let suppressGeneration = 0

  const getProgress = (): number => {
    const max = getMaxScroll()
    return progressFromScrollPosition(getScrollPos(), max)
  }

  const setProgress = (progress: number): void => {
    const max = getMaxScroll()
    const clamped = Math.max(0, Math.min(1, progress))
    const gen = ++suppressGeneration
    suppressScrollEvents = true
    setScrollPos(clamped * max)
    const release = () => {
      if (gen === suppressGeneration) {
        suppressScrollEvents = false
      }
    }
    requestAnimationFrame(() => requestAnimationFrame(release))
  }

  return {
    getProgress,
    setProgress,
    subscribe(onProgressChange): () => void {
      let rafId = 0
      const flush = () => {
        rafId = 0
        if (suppressScrollEvents) return
        onProgressChange(getProgress())
      }
      const scheduleFlush = () => {
        if (rafId !== 0) return
        rafId = requestAnimationFrame(flush)
      }
      const handler = () => scheduleFlush()
      const removeScroll = addScrollListener(handler)
      const onResize = () => scheduleFlush()
      window.addEventListener('resize', onResize)
      return () => {
        removeScroll()
        window.removeEventListener('resize', onResize)
        if (rafId !== 0) cancelAnimationFrame(rafId)
      }
    },
  }
}

/**
 * Native `window` / `documentElement` vertical scroll as a {@link ScrollDriver}.
 * Browser-only (touches `document` / `window`).
 */
export function createNativeDocumentScrollDriver(): ScrollDriver {
  const getMaxScroll = (): number => {
    const el = document.documentElement
    return Math.max(0, el.scrollHeight - window.innerHeight)
  }

  return createScrollDriverFromElement(
    getMaxScroll,
    () => window.scrollY,
    (y) => window.scrollTo({top: y, behavior: 'instant'}),
    addNativeDocumentScrollListener,
  )
}

/** Native `window` / `documentElement` horizontal scroll as a {@link ScrollDriver}. Browser-only. */
export function createNativeDocumentHorizontalScrollDriver(): ScrollDriver {
  const getMaxScroll = (): number => {
    const el = getNativeDocumentScrollingElement()
    return Math.max(0, el.scrollWidth - el.clientWidth)
  }

  const getScrollLeft = (): number => {
    const el = getNativeDocumentScrollingElement()
    return el.scrollLeft
  }

  return createScrollDriverFromElement(
    getMaxScroll,
    getScrollLeft,
    (x) => {
      getNativeDocumentScrollingElement().scrollLeft = x
    },
    addNativeDocumentScrollListener,
  )
}

/**
 * Vertical scroll on a custom overflow element as a {@link ScrollDriver}.
 *
 * @param element - The scrollable container (`overflow: auto|scroll`).
 *
 * @example
 * ```ts
 * import {attachBackstagePageScroll, createElementScrollDriver, getProject} from '@unseenco/backstage'
 *
 * const sheet = getProject('My project').sheet('Main', {sequenceMode: 'page'})
 * const el = document.querySelector<HTMLElement>('.scroll-root')!
 * attachBackstagePageScroll(sheet, {driver: createElementScrollDriver(el)})
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/manual/sheet-modes#overflow-element-scroll-no-lenis
 */
export function createElementScrollDriver(element: HTMLElement): ScrollDriver {
  const getMaxScroll = (): number =>
    Math.max(0, element.scrollHeight - element.clientHeight)

  return createScrollDriverFromElement(
    getMaxScroll,
    () => element.scrollTop,
    (y) => {
      element.scrollTop = y
    },
    (handler) => {
      element.addEventListener('scroll', handler, {passive: true})
      return () => element.removeEventListener('scroll', handler)
    },
  )
}

/**
 * Horizontal scroll on a custom overflow element as a {@link ScrollDriver}.
 * @param element - The horizontally scrollable container.
 */
export function createElementHorizontalScrollDriver(
  element: HTMLElement,
): ScrollDriver {
  const getMaxScroll = (): number =>
    Math.max(0, element.scrollWidth - element.clientWidth)

  return createScrollDriverFromElement(
    getMaxScroll,
    () => element.scrollLeft,
    (x) => {
      element.scrollLeft = x
    },
    (handler) => {
      element.addEventListener('scroll', handler, {passive: true})
      return () => element.removeEventListener('scroll', handler)
    },
  )
}

/**
 * Keeps `sheet.sequence.position` aligned with scroll progress in page mode.
 * Progress maps to `[0, sequence.length]` (length is 100 in page mode).
 */
export function attachSheetScrollDriver(
  sheet: ISheet,
  driver: ScrollDriver = createNativeDocumentScrollDriver(),
): () => void {
  rememberSheetScrollDriver(sheet, driver)
  const sequence = getEffectiveSequence(sheet)

  const syncPositionFromScroll = (progress: number) => {
    const length = val(sequence.pointer.length)
    if (length <= 0) return
    sequence.position = progress * length
  }

  const untapScroll = driver.subscribe((progress) => {
    // Another window shows the page for us, and its scroll is what counts:
    // ours can be a page with nowhere to scroll, and resizing reports that too.
    if (getRemotePageScrollMetrics()) return
    syncPositionFromScroll(progress)
    notifyPageScrollDrivenSequencePosition(sheet, sequence.position)
  })

  syncPositionFromScroll(driver.getProgress())

  return () => {
    untapScroll()
    if (sheetScrollDrivers.get(sheet) === driver) {
      sheetScrollDrivers.delete(sheet)
    }
  }
}

/** Current sequence position as page scroll progress (0–1). */
export function pageScrollProgressFromSequence(sheet: ISheet): number {
  const length = val(sheet.sequence.pointer.length)
  if (length <= 0) return 0
  return sheet.sequence.position / length
}

/** Moves the sequence playhead to `progress` (0–1, clamped) of the sequence length. */
export function setPageScrollProgress(sheet: ISheet, progress: number): void {
  const length = val(sheet.sequence.pointer.length)
  if (length <= 0) return
  const clamped = Math.max(0, Math.min(1, progress))
  sheet.sequence.position = clamped * length
}

/** Scroll to match the current sequence playhead using the sheet's active driver. */
export function syncPageScrollToSequencePosition(
  sheet: ISheet,
  driver: ScrollDriver = getSheetScrollDriver(sheet) ??
    createNativeDocumentScrollDriver(),
): void {
  // The variant being shown, whose playhead is the one that moved. It can
  // differ from the page's own while Studio is open.
  const sequence = getEffectiveSequence(sheet)
  const length = val(sequence.pointer.length)
  driver.setProgress(length > 0 ? sequence.position / length : 0)
}

/** Scroll the native document to match the current sequence playhead (page mode UI). */
export function syncNativeDocumentScrollToSequencePosition(
  sheet: ISheet,
): void {
  syncPageScrollToSequencePosition(sheet, createNativeDocumentScrollDriver())
}
