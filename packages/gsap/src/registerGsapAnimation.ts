import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {GsapTweenLike} from './gsapTypes'
import {gsapAdapter} from '@unseenco/backstage-shared/animationLibraries/gsapAdapter'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {buildGsapSheetObjectKey} from '@unseenco/backstage-shared/gsap/buildGsapSheetObjectKey'
import {resolveGsapAnimationRegistrationLabel} from '@unseenco/backstage-shared/gsap/gsapAnimationLabel'
import {getAnimationEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {releaseAutomaticRegistration} from '@unseenco/backstage-shared/autoRegister/autoRegistrations'
import {getBackstageGsapConfig} from './config'
import {registerAnimationInRegistry} from './animationRegistry'
import {formatOutlineNamespacePathKey} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {scheduleGsapTickerRafWarningCheck} from './gsapTickerRafBridge'

/** Options for {@link registerGsapAnimation}. */
export type RegisterGsapAnimationOptions = {
  /**
   * Backstage object label (shown after the `GSAP/` namespace). When omitted,
   * uses the tween/timeline `vars.id` if set.
   */
  label?: string
  /** Override namespace from {@link configureBackstageGsap}. */
  namespace?: string
  /**
   * Stable id for this animation on the sheet object. When omitted, defaults to
   * the sanitised sheet object key (e.g. `GSAP / Panel show`).
   * Re-registering with the same id updates the registry entry in place.
   */
  id?: string
  /** Clip length when adding to the sequence (defaults to tween duration). */
  defaultDuration?: number
  /** Rebuild the timeline when native child timing edits fail. */
  onRebuildTimeline?: () => GsapTweenLike
  /**
   * Whether the animation's own callbacks (`onUpdate`, `onComplete`, `onStart`,
   * `.call()` and the like) run as the sequence playhead moves it. Defaults to
   * `false`: Backstage seeks the animation silently, so scrubbing never fires
   * side effects. When `true`, callbacks fire as GSAP would fire them for the
   * same seek, so scrubbing backwards or jumping can fire them repeatedly or out
   * of order.
   */
  callbacks?: boolean
}

/** Return value of {@link registerGsapAnimation}. */
export type RegisterGsapAnimationResult = {
  /** The animation id (pass to {@link unregisterGsapAnimation}). */
  id: string
  /** The outline proxy object created for the animation. */
  sheetObject: ISheetObject<{}>
}

/**
 * Registers a GSAP tween for Backstage sequence bridging and creates an outline
 * proxy object under `GSAP/<label>` (namespace configurable).
 *
 * The animation is paused immediately so Backstage can drive progress. Pair with
 * {@link attachGsapSequenceBridge} so the sequence playhead plays it.
 *
 * @param animation - A GSAP tween or timeline (create it with `paused: true`).
 * @param sheet - The sheet to bind the animation to.
 * @param options - Label, id and clip defaults; see {@link RegisterGsapAnimationOptions}.
 * @returns The animation `id` and its outline `sheetObject`.
 *
 * @example
 * ```ts
 * import gsap from 'gsap'
 * import {getProject} from '@unseenco/backstage'
 * import {attachGsapSequenceBridge, registerGsapAnimation} from '@unseenco/backstage/gsap'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachGsapSequenceBridge(sheet)
 * const tween = gsap.to('.box', {x: 100, duration: 1, paused: true})
 * registerGsapAnimation(tween, sheet, {label: 'Box move'})
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/integrations/gsap
 */
export function registerGsapAnimation(
  animation: GsapTweenLike,
  sheet: ISheet,
  options: RegisterGsapAnimationOptions,
): RegisterGsapAnimationResult {
  // A hand registration replaces an automatic one for the same animation.
  releaseAutomaticRegistration(animation)

  const config = getBackstageGsapConfig()
  const namespace = options.namespace ?? config.namespace ?? 'GSAP'
  const label = resolveGsapAnimationRegistrationLabel(animation, options.label)
  const objectKey = buildGsapSheetObjectKey(namespace, label)
  const id = options.id ?? objectKey

  gsapAdapter.pause(animation)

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
      (sheet.getSequenceMode() === 'page' ? 10 : undefined),
    onRebuildTimeline: options.onRebuildTimeline,
    callbacks: options.callbacks,
  })

  scheduleGsapTickerRafWarningCheck()

  return {id, sheetObject: sheetObjectPublic}
}
