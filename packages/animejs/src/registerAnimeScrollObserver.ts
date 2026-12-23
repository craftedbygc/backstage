import type {ISheet} from '@unseenco/backstage'
import {getBackstagePageScrollContext} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {buildGsapSheetObjectKey} from '@unseenco/backstage-shared/gsap/buildGsapSheetObjectKey'
import {extractScrollTriggerLayout} from '@unseenco/backstage-shared/gsap/extractScrollTriggerLayout'
import {
  findScrollTriggerEntryByInstance,
  listScrollTriggerEntriesForSheet,
  registerScrollTriggerInRegistry,
  sheetAddressKey,
  unregisterScrollTriggerOnSheet,
  updateScrollTriggerLayoutInRegistry,
} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import type {GsapScrollTriggerRegistryEntry} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import {formatOutlineNamespacePathKey} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {animeAdapter} from './animeAdapter'
import {getBackstageAnimeConfig} from './config'
import {
  createScrollObserverSurface,
  isScrollObserverMeasured,
} from './scrollObserverSurface'
import type {
  AnimeScrollObserverLike,
  ScrollObserverSurface,
} from './scrollObserverSurface'

/** Options for {@link registerAnimeScrollObserver}. */
export type RegisterAnimeScrollObserverOptions = {
  /** Name shown on the sequencer bar (under `Anime.js / ScrollObservers /`). */
  label: string
  /** Override namespace from {@link configureBackstageAnime}. */
  namespace?: string
  /** Stable id for this observer on the sheet; defaults to the observer's `id` if it is a string. Pass to {@link unregisterAnimeScrollObserver}. */
  id?: string
}

/** Return value of {@link registerAnimeScrollObserver}. */
export type RegisterAnimeScrollObserverResult = {
  /** The registration id (pass to {@link unregisterAnimeScrollObserver}). */
  id: string
  /** The outline proxy object created for the observer. */
  sheetObject: ReturnType<ISheet['object']>
}

/** Frames to wait for Anime.js to measure a new observer before giving up. */
const MAX_WAIT_FRAMES = 120

const disposers = new Map<string, () => void>()
const surfaces = new WeakMap<object, ScrollObserverSurface>()

const nextFrame = (fn: () => void) =>
  typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(fn)
    : setTimeout(fn, 16)

/**
 * Re-reads the layout of one registered observer into the registry, without
 * asking Anime.js to measure again. Drops the bar when the observer turns out
 * not to use the page scroll.
 */
function readLayout(
  sheet: ISheet,
  entry: GsapScrollTriggerRegistryEntry,
): void {
  const sheetInternal = privateAPI(sheet)
  const sheetKey = sheetAddressKey(sheetInternal.address)
  const extracted = extractScrollTriggerLayout(entry.scrollTrigger, {
    sequenceLength: sheetInternal.getSequence().length,
    id: entry.id,
    label: entry.label,
    pageScrollContext: getBackstagePageScrollContext(),
    adapter: animeAdapter,
    scrollObserver: true,
  })
  if (extracted.ok) {
    updateScrollTriggerLayoutInRegistry(sheetKey, entry.id, extracted.value)
  } else if (extracted.reason === 'unsupported_scroller') {
    console.warn(
      `[backstage-animejs] Skipped ScrollObserver "${entry.label}": its container or axis does not match the configured page scroll (see configureBackstageAnime pageScroll).`,
    )
    unregisterScrollTriggerOnSheet(sheetInternal.address, entry.id)
  }
}

/** Makes Anime.js re-measure an observer, which seeks its linked animation to 0 and back. */
function remeasure(observer: AnimeScrollObserverLike): void {
  if (!isScrollObserverMeasured(observer)) return
  try {
    observer.container.updateBounds?.()
    observer.updateBounds?.()
  } catch (error) {
    console.warn(
      '[backstage-animejs] Could not re-measure a ScrollObserver.',
      error,
    )
  }
}

/**
 * Registers an Anime.js `onScroll()` observer for read-only visualization on the
 * page-mode sequencer, under `Anime.js / ScrollObservers / <label>`. The bar spans
 * the scroll distance between the observer's `enter` and `leave`; a linked
 * animation shows its timeline children inside it. An observer with no linked
 * animation (callbacks only) is a plain bar.
 *
 * Anime.js measures an observer one frame after you create it. Registration does
 * not wait: the bar appears with the first measurement and follows later
 * refreshes (resize, content changes).
 *
 * Throws if the sheet is not in `sequenceMode: 'page'`, or when the observer's
 * container or axis does not match the page scroll (`configureBackstageAnime({pageScroll})`).
 *
 * @param observer - The result of `onScroll({...})`, also when passed as `autoplay`.
 * @param sheet - A sheet created with `sequenceMode: 'page'`.
 * @param options - Label and optional id; see {@link RegisterAnimeScrollObserverOptions}.
 *
 * @example
 * ```ts
 * import {animate, onScroll} from 'animejs'
 * import {registerAnimeScrollObserver} from '@unseenco/backstage/animejs'
 *
 * const observer = onScroll({target: '.hero', enter: 'top top', leave: 'bottom top', sync: true})
 * animate('.hero h1', {y: -100, autoplay: observer})
 * registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
 * ```
 */
export function registerAnimeScrollObserver(
  observer: AnimeScrollObserverLike,
  sheet: ISheet,
  options: RegisterAnimeScrollObserverOptions,
): RegisterAnimeScrollObserverResult {
  if (sheet.getSequenceMode() !== 'page') {
    throw new Error(
      'registerAnimeScrollObserver() requires the sheet to use sequenceMode "page".',
    )
  }
  const config = getBackstageAnimeConfig()
  const namespace = options.namespace ?? config.namespace ?? 'Anime.js'
  const sheetInternal = privateAPI(sheet)
  const sheetKey = sheetAddressKey(sheetInternal.address)
  // One surface per observer, so registering the same observer twice is noticed.
  let surface = surfaces.get(observer)
  if (!surface) {
    surface = createScrollObserverSurface(observer)
    surfaces.set(observer, surface)
  }

  const existing = findScrollTriggerEntryByInstance(sheetKey, surface)
  if (existing?.sheetObject) {
    console.warn(
      `[backstage-animejs] ScrollObserver "${options.label}" is already registered for this sheet (id "${existing.id}"). Skipping duplicate registration.`,
    )
    return {id: existing.id, sheetObject: existing.sheetObject.publicApi}
  }

  const pageScrollContext = getBackstagePageScrollContext()
  const id =
    options.id ??
    (typeof observer.id === 'string'
      ? observer.id
      : `so_${options.label.replace(/\s+/g, '_')}`)
  const extracted = extractScrollTriggerLayout(surface, {
    sequenceLength: sheetInternal.getSequence().length,
    id,
    label: options.label,
    pageScrollContext,
    adapter: animeAdapter,
    scrollObserver: true,
  })
  if (!extracted.ok && extracted.reason === 'unsupported_scroller') {
    throw new Error(
      `Could not register ScrollObserver "${options.label}": its container or axis does not match the configured page scroll (see configureBackstageAnime pageScroll).`,
    )
  }

  const objectKey = buildGsapSheetObjectKey(
    namespace,
    `ScrollObservers / ${options.label}`,
  )
  const sheetObjectPublic = sheet.object(objectKey, {}, {reconfigure: false})
  const sheetObjectInternal = privateAPI(sheetObjectPublic)

  if (config.outlineNamespace) {
    sheetInternal.template.setOutlineNamespaceConfig(
      formatOutlineNamespacePathKey([namespace]),
      config.outlineNamespace,
    )
  }

  const entry: GsapScrollTriggerRegistryEntry = {
    id,
    label: options.label,
    scrollTrigger: surface,
    adapter: animeAdapter,
    scrollObserver: true,
    remeasure: () => remeasure(observer),
    sheetObject: sheetObjectInternal,
    // Placeholder until Anime.js has measured the observer.
    layout: extracted.ok ? extracted.value.layout : {start: 0, duration: 0.01},
    kind: extracted.ok ? extracted.value.kind : 'tween',
    animationSpanSeconds: extracted.ok
      ? extracted.value.animationSpanSeconds
      : 0.01,
    timelineChildren: extracted.ok ? extracted.value.timelineChildren : [],
  }
  if (registerScrollTriggerInRegistry(sheetKey, entry) === 'duplicate') {
    console.warn(
      `[backstage-animejs] ScrollObserver "${options.label}" is already registered for this sheet (id "${id}"). Skipping duplicate registration.`,
    )
    return {id, sheetObject: sheetObjectPublic}
  }

  const current = () =>
    listScrollTriggerEntriesForSheet(sheetKey).find((e) => e.id === id)
  const refresh = () => {
    const live = current()
    if (live) readLayout(sheet, live)
  }

  // Anime.js re-measures after a resize and then calls `onResize`.
  const previousOnResize = observer.onResize
  observer.onResize = (o) => {
    previousOnResize?.(o)
    refresh()
  }

  let frames = 0
  const waitForMeasure = () => {
    if (!current() || isScrollObserverMeasured(observer)) {
      refresh()
      return
    }
    if (++frames < MAX_WAIT_FRAMES) nextFrame(waitForMeasure)
  }
  if (!extracted.ok) nextFrame(waitForMeasure)

  disposers.set(`${sheetKey}|${id}`, () => {
    if (observer.onResize !== previousOnResize) {
      observer.onResize = previousOnResize
    }
  })

  return {id, sheetObject: sheetObjectPublic}
}

/** @internal Called by {@link unregisterAnimeScrollObserver}. */
export function disposeAnimeScrollObserver(sheetKey: string, id: string): void {
  const key = `${sheetKey}|${id}`
  disposers.get(key)?.()
  disposers.delete(key)
}
