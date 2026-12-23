import type {ISheet} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {unregisterAnimationOnSheet} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'

/** Options for {@link unregisterAnimeAnimation}. */
export type UnregisterAnimeAnimationOptions = {
  /** The `id` returned by {@link registerAnimeAnimation}. */
  id: string
}

/**
 * Removes an animation registered with {@link registerAnimeAnimation} from the shared
 * registry. Prefer letting {@link ISheet.unload} / {@link ISheet.detachObject} clear
 * registrations automatically.
 *
 * @example
 * ```ts
 * import {registerAnimeAnimation, unregisterAnimeAnimation} from '@unseenco/backstage/animejs'
 *
 * const {id} = registerAnimeAnimation(animation, sheet, {label: 'Box move'})
 * unregisterAnimeAnimation(sheet, {id})
 * ```
 */
export function unregisterAnimeAnimation(
  sheet: ISheet,
  options: UnregisterAnimeAnimationOptions,
): void {
  unregisterAnimationOnSheet(privateAPI(sheet).address, options.id)
}
