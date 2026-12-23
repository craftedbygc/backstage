import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {buildGsapSheetObjectKey} from '@unseenco/backstage-shared/gsap/buildGsapSheetObjectKey'
import {
  getAnimationEntry,
  registerAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {formatOutlineNamespacePathKey} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {releaseAutomaticRegistration} from '@unseenco/backstage-shared/autoRegister/autoRegistrations'
import {animeAdapter} from './animeAdapter'
import type {AnimeAnimationLike} from './animeAdapter'
import {getBackstageAnimeConfig} from './config'

/** Options for {@link registerAnimeAnimation}. */
export type RegisterAnimeAnimationOptions = {
  /**
   * Backstage object label (shown after the `Anime.js/` namespace). When omitted,
   * uses the `id` you gave the animation, or `Anime.js animation`.
   */
  label?: string
  /** Override namespace from {@link configureBackstageAnime}. */
  namespace?: string
  /**
   * Stable id for this animation on the sheet object. When omitted, defaults to
   * the sanitised sheet object key (e.g. `Anime.js / Panel show`).
   * Re-registering with the same id updates the registry entry in place.
   */
  id?: string
  /** Clip length in seconds when adding to the sequence (defaults to the animation's duration). */
  defaultDuration?: number
  /** Rebuild the timeline when native child timing edits fail. */
  onRebuildTimeline?: () => AnimeAnimationLike
  /**
   * Run the animation's own callbacks (`onUpdate`, `onComplete`, …) while the
   * sequence plays it. Off by default, so scrubbing does not fire them.
   */
  callbacks?: boolean
}

/** Return value of {@link registerAnimeAnimation}. */
export type RegisterAnimeAnimationResult = {
  /** The animation id (pass to {@link unregisterAnimeAnimation}). */
  id: string
  /** The outline proxy object created for the animation. */
  sheetObject: ISheetObject<{}>
}

/**
 * Registers an Anime.js animation, timeline, timer or `waapi.animate()` animation for
 * Backstage sequence bridging and creates an outline proxy object under
 * `Anime.js/<label>` (namespace configurable).
 *
 * The animation is paused immediately so Backstage can drive it. Pair with
 * {@link attachAnimeSequenceBridge} so the sequence playhead plays it.
 *
 * Anime.js reads start values when an animation is created, not when it first
 * plays. Two clips that animate the same property one after the other therefore
 * both start from the value the target had at creation, unless you give explicit
 * `from` values (`x: [100, 300]`) or put the steps in one timeline. On Anime.js v4,
 * separate animations on the same property also cancel each other (the newer one
 * takes the property): create them with `composition: 'none'`.
 *
 * @param animation - An Anime.js animation, timeline, timer or WAAPI animation (create it with `autoplay: false`).
 * @param sheet - The sheet to bind the animation to.
 * @param options - Label, id and clip defaults; see {@link RegisterAnimeAnimationOptions}.
 * @returns The animation `id` and its outline `sheetObject`.
 *
 * @example
 * ```ts
 * import {animate} from 'animejs'
 * import {getProject} from '@unseenco/backstage'
 * import {attachAnimeSequenceBridge, registerAnimeAnimation} from '@unseenco/backstage/animejs'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachAnimeSequenceBridge(sheet)
 * const move = animate('.box', {x: 100, duration: 1000, autoplay: false})
 * registerAnimeAnimation(move, sheet, {label: 'Box move'})
 * ```
 */
export function registerAnimeAnimation(
  animation: AnimeAnimationLike,
  sheet: ISheet,
  options: RegisterAnimeAnimationOptions = {},
): RegisterAnimeAnimationResult {
  // A hand registration replaces an automatic one for the same animation.
  releaseAutomaticRegistration(animation)

  const config = getBackstageAnimeConfig()
  const namespace = options.namespace ?? config.namespace ?? 'Anime.js'
  const label =
    options.label || animeAdapter.readId(animation) || 'Anime.js animation'
  const objectKey = buildGsapSheetObjectKey(namespace, label)
  const id = options.id ?? objectKey

  // A native animation stops syncing once it finishes, unless it persists.
  if ('persist' in animation) (animation as {persist: boolean}).persist = true
  animation.pause()

  const sheetObjectPublic = sheet.object(objectKey, {}, {reconfigure: false})
  const sheetObjectInternal = privateAPI(sheetObjectPublic)

  const existing = getAnimationEntry(sheetObjectInternal, id)

  if (config.outlineNamespace && !existing) {
    privateAPI(sheet).template.setOutlineNamespaceConfig(
      formatOutlineNamespacePathKey([namespace]),
      config.outlineNamespace,
    )
  }

  registerAnimationInRegistry({
    id,
    label,
    animation,
    sheetObject: sheetObjectInternal,
    defaultDuration:
      options.defaultDuration ??
      (sheet.getSequenceMode() === 'page'
        ? 10
        : animeAdapter.readDuration(animation)),
    onRebuildTimeline: options.onRebuildTimeline,
    adapter: animeAdapter,
    callbacks: options.callbacks,
  })

  return {id, sheetObject: sheetObjectPublic}
}
