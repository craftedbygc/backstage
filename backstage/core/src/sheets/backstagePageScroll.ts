import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import {
  createElementHorizontalScrollDriver,
  createElementScrollDriver,
  createNativeDocumentHorizontalScrollDriver,
  createNativeDocumentScrollDriver,
} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import type {ScrollDriver} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import {
  defaultPageScrollContext,
  isNativeDocumentScroller,
  resolvePageScrollAxis,
  setActivePageScrollContext,
} from '@unseenco/backstage/sheets/pageScrollContext'
import type {
  PageScrollAxis,
  PageScrollContext,
  PageScrollScroller,
} from '@unseenco/backstage/sheets/pageScrollContext'

/** Options for {@link configureBackstagePageScroll}. */
export type BackstagePageScrollConfig = {
  /** Default scroller for page-mode layout helpers; `null` = native document. */
  scroller?: PageScrollScroller
  /** Scroll axis (default vertical). */
  axis?: PageScrollAxis
}

let pageScrollConfig: BackstagePageScrollConfig = {}

function buildPageScrollContextFromConfig(): PageScrollContext {
  return {
    scroller: pageScrollConfig.scroller ?? defaultPageScrollContext.scroller,
    axis: pageScrollConfig.axis ?? defaultPageScrollContext.axis,
  }
}

/**
 * Sets the default scroller and axis used by page-mode helpers ({@link attachBackstagePageScroll},
 * {@link createDefaultPageScrollDriver}). Call before attaching scroll. Omitted fields keep their previous value.
 *
 * @returns An object whose `reset()` restores the previous configuration.
 *
 * @example
 * ```ts
 * import {configureBackstagePageScroll} from '@unseenco/backstage'
 *
 * // Scroll an overflow container instead of the document:
 * configureBackstagePageScroll({scroller: document.querySelector('.scroll-root')})
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/manual/sheet-modes#page-mode
 */
export function configureBackstagePageScroll(
  config: BackstagePageScrollConfig,
): {
  reset: () => void
} {
  const prev = pageScrollConfig
  pageScrollConfig = {
    scroller: config.scroller ?? prev.scroller,
    axis: config.axis ?? prev.axis,
  }
  if (config.scroller !== undefined || config.axis !== undefined) {
    setActivePageScrollContext(buildPageScrollContextFromConfig())
  }
  return {
    reset() {
      pageScrollConfig = prev
      setActivePageScrollContext(
        prev.scroller !== undefined || prev.axis !== undefined
          ? {
              scroller: prev.scroller ?? defaultPageScrollContext.scroller,
              axis: prev.axis ?? defaultPageScrollContext.axis,
            }
          : defaultPageScrollContext,
      )
    },
  }
}

/** Returns the config set by {@link configureBackstagePageScroll} (empty object when unset). */
export function getBackstagePageScrollConfig(): BackstagePageScrollConfig {
  return pageScrollConfig
}

/** Active page scroll context from {@link configureBackstagePageScroll}. */
export function getBackstagePageScrollContext(): PageScrollContext {
  const ctx = buildPageScrollContextFromConfig()
  setActivePageScrollContext(ctx)
  return ctx
}

/**
 * Creates the native {@link ScrollDriver} for the configured page scroller: the document
 * (`null`) or an overflow `HTMLElement`, vertical or horizontal.
 *
 * @param scroller - Scroll container; defaults to the configured scroller (`null` = the document).
 * @param axis - `'vertical'` (default) or `'horizontal'`.
 */
export function createDefaultPageScrollDriver(
  scroller: PageScrollScroller = getBackstagePageScrollContext().scroller,
  axis: PageScrollAxis = resolvePageScrollAxis(getBackstagePageScrollContext()),
): ScrollDriver {
  if (
    typeof document !== 'undefined' &&
    scroller != null &&
    !isNativeDocumentScroller(scroller) &&
    scroller instanceof HTMLElement
  ) {
    return axis === 'horizontal'
      ? createElementHorizontalScrollDriver(scroller)
      : createElementScrollDriver(scroller)
  }
  return axis === 'horizontal'
    ? createNativeDocumentHorizontalScrollDriver()
    : createNativeDocumentScrollDriver()
}

/** Options for {@link attachBackstagePageScroll}. */
export type AttachBackstagePageScrollOptions = {
  /** Custom driver (Lenis, overflow element, etc.). Defaults to the native driver for the configured scroller. */
  driver?: ScrollDriver
}

/**
 * Wires page-mode scroll → sequence sync using {@link configureBackstagePageScroll}
 * or an explicit driver (Lenis, overflow containers, etc.). The sheet should use `sequenceMode: 'page'`.
 *
 * @param sheet - The page-mode sheet to drive from scroll.
 * @param options - Optional custom `driver`.
 * @returns A cleanup function that detaches the scroll driver.
 *
 * @example
 * ```ts
 * import {attachBackstagePageScroll, getProject} from '@unseenco/backstage'
 * import {createLenisScrollDriver} from '@unseenco/backstage/lenis'
 *
 * const sheet = getProject('My project').sheet('Main', {sequenceMode: 'page'})
 * const detach = attachBackstagePageScroll(sheet, {driver: createLenisScrollDriver(lenis)})
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/manual/sheet-modes#wiring-scroll-unseencobackstage
 */
export function attachBackstagePageScroll(
  sheet: ISheet,
  options: AttachBackstagePageScrollOptions = {},
): () => void {
  const ctx = getBackstagePageScrollContext()
  const driver =
    options.driver ??
    createDefaultPageScrollDriver(ctx.scroller, resolvePageScrollAxis(ctx))
  sheet.setPageScrollDriver(driver)
  return () => {
    sheet.setPageScrollDriver(undefined)
  }
}
