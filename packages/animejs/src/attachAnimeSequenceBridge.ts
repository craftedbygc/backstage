import type {ISheet} from '@unseenco/backstage'
import {attachGsapSequenceBridge} from '@unseenco/backstage'

/**
 * Drives the Anime.js animations registered on a sheet (via `registerAnimeAnimation`
 * from `@unseenco/backstage/animejs`) from that sheet's sequence playhead. Call once
 * per sheet. It is the same bridge GSAP uses: one sheet can mix both libraries.
 *
 * @param sheet - The sheet whose sequence should drive its registered animations.
 * @returns Disposer: call it to detach the bridge.
 *
 * @example
 * ```ts
 * import {animate} from 'animejs'
 * import {getProject} from '@unseenco/backstage'
 * import {
 *   attachAnimeSequenceBridge,
 *   registerAnimeAnimation,
 * } from '@unseenco/backstage/animejs'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachAnimeSequenceBridge(sheet)
 * registerAnimeAnimation(
 *   animate('.box', {x: 100, duration: 1000, autoplay: false}),
 *   sheet,
 *   {label: 'Box move'},
 * )
 * ```
 */
export function attachAnimeSequenceBridge(sheet: ISheet): () => void {
  return attachGsapSequenceBridge(sheet)
}
