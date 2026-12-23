import type {AnimationLibraryId} from './types'

/**
 * For Studio wording where no live entry (and so no adapter) is at hand, such as
 * a clip row whose animation was never registered this session. Matches
 * `adapter.displayName`.
 */
export const ANIMATION_LIBRARY_DISPLAY_NAMES: Record<
  AnimationLibraryId,
  string
> = {
  gsap: 'GSAP',
  animejs: 'Anime.js',
}

/** What each library calls its scroll-linked controller. */
export const SCROLL_CONTROLLER_DISPLAY_NAMES: Record<
  AnimationLibraryId,
  string
> = {
  gsap: 'ScrollTrigger',
  animejs: 'ScrollObserver',
}
