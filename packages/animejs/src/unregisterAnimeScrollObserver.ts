import type {ISheet} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {
  sheetAddressKey,
  unregisterScrollTriggerOnSheet,
} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import {disposeAnimeScrollObserver} from './registerAnimeScrollObserver'

/** Options for {@link unregisterAnimeScrollObserver}. */
export type UnregisterAnimeScrollObserverOptions = {
  /** The `id` returned by {@link registerAnimeScrollObserver}. */
  id: string
}

/**
 * Removes a ScrollObserver registration from the shared registry.
 * {@link ISheet.unload} and {@link ISheet.detachObject} clear these automatically.
 *
 * @example
 * ```ts
 * import {unregisterAnimeScrollObserver} from '@unseenco/backstage/animejs'
 *
 * const {id} = registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
 * unregisterAnimeScrollObserver(sheet, {id})
 * ```
 */
export function unregisterAnimeScrollObserver(
  sheet: ISheet,
  options: UnregisterAnimeScrollObserverOptions,
): void {
  const address = privateAPI(sheet).address
  disposeAnimeScrollObserver(sheetAddressKey(address), options.id)
  unregisterScrollTriggerOnSheet(address, options.id)
}
