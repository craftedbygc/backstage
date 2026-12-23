import type {OutlineNamespaceConfig} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {configureBackstagePageScroll} from '@unseenco/backstage'
import type {PageScrollAxis, PageScrollScroller} from '@unseenco/backstage'
import {setConfiguredAnimationNamespace} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'

/** Page-scroll settings for {@link configureBackstageAnime}, used with sheets in `sequenceMode: 'page'`. */
export type BackstageAnimePageScrollConfig = {
  /** Scroll container that scroll observers must use; `null` = native document. */
  scroller?: PageScrollScroller
  /** Page scroll axis (default vertical). */
  axis?: PageScrollAxis
}

/** Options accepted by {@link configureBackstageAnime}. All fields are optional and merge over the previous config. */
export type BackstageAnimeConfig = {
  /** Outline namespace segment for Anime.js proxy objects (default `Anime.js`). */
  namespace?: string
  /** Applied to each sheet when the first Anime.js object is registered on it. */
  outlineNamespace?: OutlineNamespaceConfig
  /**
   * Page-scroll container and axis. Scroll observers registered with
   * {@link registerAnimeScrollObserver} must use the same ones. It is the same
   * setting as `configureBackstageGsap({pageScroll})`.
   */
  pageScroll?: BackstageAnimePageScrollConfig
}

let activeConfig: BackstageAnimeConfig = {
  namespace: 'Anime.js',
  outlineNamespace: {defaultCollapsed: false},
}

setConfiguredAnimationNamespace('animejs', activeConfig.namespace!)

/**
 * Configures the Anime.js extension (outline namespace, page scroll). Call once at startup, before
 * {@link registerAnimeAnimation}. Fields you omit keep their previous value.
 *
 * @param config - Settings to apply; see {@link BackstageAnimeConfig}.
 * @returns An object whose `reset()` restores the previous configuration.
 *
 * @example
 * ```ts
 * import {configureBackstageAnime} from '@unseenco/backstage/animejs'
 *
 * configureBackstageAnime({
 *   namespace: 'Anime.js',
 *   outlineNamespace: {defaultCollapsed: true},
 *   pageScroll: {axis: 'vertical'},
 * })
 * ```
 */
export function configureBackstageAnime(config: BackstageAnimeConfig): {
  reset: () => void
} {
  const prev = activeConfig
  activeConfig = {
    namespace: config.namespace ?? prev.namespace ?? 'Anime.js',
    outlineNamespace: config.outlineNamespace ?? prev.outlineNamespace,
    pageScroll: config.pageScroll ?? prev.pageScroll,
  }
  setConfiguredAnimationNamespace('animejs', activeConfig.namespace!)
  // The same setting core's page scroll helpers read, so they agree with the observers.
  const pageScroll =
    config.pageScroll && configureBackstagePageScroll(config.pageScroll)

  return {
    reset() {
      activeConfig = prev
      setConfiguredAnimationNamespace('animejs', prev.namespace ?? 'Anime.js')
      pageScroll?.reset()
    },
  }
}

/** Returns the active Anime.js extension config (defaults merged with any {@link configureBackstageAnime} calls). */
export function getBackstageAnimeConfig(): BackstageAnimeConfig {
  return activeConfig
}
