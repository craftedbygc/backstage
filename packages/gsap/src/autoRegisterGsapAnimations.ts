import type {ISheet} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {
  forgetAutomaticRegistration,
  isAutomaticallyRegistered,
  releaseAutomaticRegistration,
  runAsAutomaticRegistration,
  trackAutomaticRegistration,
} from '@unseenco/backstage-shared/autoRegister/autoRegistrations'
import {
  allocateAutoName,
  buildAutoBaseName,
} from '@unseenco/backstage-shared/autoRegister/autoRegisterNaming'
import {removeAutoRegisteredObject} from '@unseenco/backstage-shared/autoRegister/removeAutoRegisteredObject'
import {buildGsapSheetObjectKey} from '@unseenco/backstage-shared/gsap/buildGsapSheetObjectKey'
import {listAnimationEntries} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {getBackstageGsapConfig} from './config'
import type {GsapTweenLike} from './gsapTypes'
import {registerGsapAnimation} from './registerGsapAnimation'

/** Options for {@link autoRegisterGsapAnimations}. */
export type AutoRegisterGsapAnimationsOptions = {
  /**
   * Narrows what is registered, on top of the default rule (only animations
   * created with `paused: true`). Called once per animation. Return `false` to
   * leave an animation alone.
   */
  filter?: (animation: GsapTweenLike) => boolean
  /** Override namespace from {@link configureBackstageGsap}. */
  namespace?: string
  /**
   * Run the animations' own callbacks while the sequence plays them. Off by
   * default; see {@link RegisterGsapAnimationOptions.callbacks}.
   */
  callbacks?: boolean
}

/** Minimal `gsap` surface needed by {@link autoRegisterGsapAnimations}. */
export type GsapAutoRegisterLike = {
  ticker: {
    add(fn: (time: number) => void): unknown
    remove(fn: (time: number) => void): unknown
  }
  globalTimeline: {
    getChildren(nested: boolean, tweens: boolean, timelines: boolean): unknown[]
  }
}

type GsapInternals = GsapTweenLike & {
  vars?: Record<string, unknown>
  parent?: unknown
  paused?: () => boolean
  kill?: (...args: unknown[]) => unknown
  revert?: (...args: unknown[]) => unknown
  targets?: () => unknown[]
  scrollTrigger?: unknown
  /** Previous sibling in the parent's linked list. */
  _prev?: GsapInternals
}

type GlobalTimelineInternals = GsapAutoRegisterLike['globalTimeline'] & {
  _last?: GsapInternals
}

/** Tween vars that are settings, not animated properties. */
const NON_PROPERTY_VARS = new Set([
  'id',
  'duration',
  'delay',
  'ease',
  'paused',
  'repeat',
  'repeatDelay',
  'repeatRefresh',
  'yoyo',
  'yoyoEase',
  'stagger',
  'overwrite',
  'immediateRender',
  'lazy',
  'data',
  'scrollTrigger',
  'runBackwards',
  'startAt',
  'keyframes',
  'css',
  'inherit',
  'parent',
  'reversed',
  'callbackScope',
  'snap',
  'modifiers',
  'roundProps',
  'defaults',
  'smoothChildTiming',
  'autoRemoveChildren',
  'useFrames',
  'onComplete',
])

/**
 * `gsap.quickTo()` makes a paused tween of `"+=0.1"` with `stagger: 0` and
 * replays it by `resetTo()`. It is a tool for reacting to input, not an animation.
 */
function isQuickTo(animation: GsapInternals): boolean {
  const vars = animation.vars
  return !!vars && vars.stagger === 0 && Object.values(vars).includes('+=0.1')
}

/**
 * GSAP removes a tween from `globalTimeline` when it finishes, so a missing
 * parent does not mean it was killed. `kill()` and `revert()` are what end an
 * animation: `gsap.context().revert()`, `killTweensOf()` and `overwrite` all go
 * through them. Their wrappers hold no reference to the animation.
 */
const watched = new WeakSet<object>()
function watchForKill(animation: GsapInternals): void {
  if (watched.has(animation)) return
  watched.add(animation)
  const kill = animation.kill
  if (typeof kill === 'function') {
    animation.kill = function (this: GsapInternals, ...args: unknown[]) {
      const hadParent = !!this.parent
      const result = kill.apply(this, args)
      // A kill of some targets or props leaves the tween in its parent.
      if (hadParent && !this.parent) releaseAutomaticRegistration(this)
      return result
    }
  }
  const revert = animation.revert
  if (typeof revert === 'function') {
    animation.revert = function (this: GsapInternals, ...args: unknown[]) {
      const result = revert.apply(this, args)
      const config = args[0] as {kill?: boolean} | undefined
      if (config?.kill !== false) releaseAutomaticRegistration(this)
      return result
    }
  }
}

function isCallbackVar(name: string): boolean {
  return /^on[A-Z]/.test(name)
}

function readVarNames(vars: Record<string, unknown> | undefined): string[] {
  if (!vars) return []
  const names: string[] = []
  const add = (source: Record<string, unknown>) => {
    for (const key of Object.keys(source)) {
      if (!NON_PROPERTY_VARS.has(key) && !isCallbackVar(key)) names.push(key)
    }
  }
  add(vars)
  if (Array.isArray(vars.keyframes)) {
    for (const frame of vars.keyframes) {
      if (frame && typeof frame === 'object') {
        add(frame as Record<string, unknown>)
      }
    }
  }
  if (vars.css && typeof vars.css === 'object') {
    add(vars.css as Record<string, unknown>)
  }
  return names
}

function isTimeline(animation: GsapInternals): boolean {
  return typeof animation.getChildren === 'function'
}

function readTweens(animation: GsapInternals): GsapInternals[] {
  return isTimeline(animation)
    ? (animation.getChildren!(true, true, false) as GsapInternals[])
    : [animation]
}

function readTargets(animation: GsapInternals): unknown[] {
  const targets: unknown[] = []
  for (const tween of readTweens(animation)) {
    if (typeof tween.targets === 'function') targets.push(...tween.targets())
  }
  return targets
}

/**
 * Registers GSAP tweens and timelines on `sheet` as they are created, so you do
 * not call {@link registerGsapAnimation} for each one. Opt in by calling it
 * once at startup, and pair it with {@link attachGsapSequenceBridge}.
 *
 * Only animations created with `paused: true` are taken, because registering an
 * animation pauses it. These are left alone: animations with a `scrollTrigger`,
 * children of timelines, `delayedCall()`s, zero-duration `set()`s, and ones you
 * registered by hand (a later hand registration replaces the automatic one).
 *
 * It looks at `gsap.globalTimeline` once when called and then on every
 * `gsap.ticker` tick, so an animation is registered a frame or so after it is
 * created, when a timeline has its children. When `kill()`,
 * `revert()`, `gsap.context().revert()`, `killTweensOf()` or `overwrite` ends a
 * registered animation, its registration is removed straight away. An animation
 * that finishes playing stays registered. `gsap.quickTo()` tweens are skipped.
 *
 * Give animations an `id`: it becomes their name, and Studio finds placed clips
 * again by name. Without one the name comes from the targets and the animated
 * properties (`.box x, rotate`), with ` 2`, ` 3` for repeats in creation order,
 * so it changes when that code does.
 *
 * @param gsap - The `gsap` object (anything with `ticker` and `globalTimeline`).
 * @param sheet - The sheet to register the animations on.
 * @param options - See {@link AutoRegisterGsapAnimationsOptions}.
 * @returns `stop()`: animations created after it are not picked up. What was
 * registered stays.
 *
 * @example
 * ```ts
 * import gsap from 'gsap'
 * import {getProject} from '@unseenco/backstage'
 * import {
 *   attachGsapSequenceBridge,
 *   autoRegisterGsapAnimations,
 * } from '@unseenco/backstage/gsap'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachGsapSequenceBridge(sheet)
 * autoRegisterGsapAnimations(gsap, sheet)
 * gsap.to('.box', {x: 100, paused: true, id: 'box-move'})
 * ```
 */
export function autoRegisterGsapAnimations(
  gsap: GsapAutoRegisterLike,
  sheet: ISheet,
  options: AutoRegisterGsapAnimationsOptions = {},
): () => void {
  const globalTimeline = gsap.globalTimeline as GlobalTimelineInternals
  const seen = new WeakSet<object>()
  let stopped = false

  const consider = (animation: GsapInternals) => {
    if (animation.parent !== globalTimeline) return
    if (animation.vars?.paused !== true || !animation.paused?.()) return
    if (animation.scrollTrigger || animation.vars.scrollTrigger) return
    if (!(animation.duration() > 0)) return
    if (isQuickTo(animation)) return
    const targets = readTargets(animation)
    // delayedCall() tweens a function.
    if (
      !isTimeline(animation) &&
      targets.length > 0 &&
      targets.every((t) => typeof t === 'function')
    ) {
      return
    }
    if (isAutomaticallyRegistered(animation)) return
    if (listAnimationEntries().some((e) => e.animation === animation)) return
    if (options.filter && !options.filter(animation)) return

    const namespace =
      options.namespace ?? getBackstageGsapConfig().namespace ?? 'GSAP'
    const id = animation.vars.id
    const base = buildAutoBaseName({
      id: typeof id === 'string' ? id : undefined,
      targets,
      props: readTweens(animation).flatMap((tween) => readVarNames(tween.vars)),
      isTimeline: isTimeline(animation),
    })
    const scope = `${JSON.stringify(privateAPI(sheet).address)}|${namespace}`
    const slot = allocateAutoName(scope, base)
    try {
      const result = runAsAutomaticRegistration(() =>
        registerGsapAnimation(animation, sheet, {
          label: slot.name,
          namespace: options.namespace,
          callbacks: options.callbacks,
        }),
      )
      const objectKey = buildGsapSheetObjectKey(namespace, slot.name)
      trackAutomaticRegistration(animation, () => {
        slot.release()
        removeAutoRegisteredObject(
          sheet,
          privateAPI(sheet),
          result.id,
          objectKey,
        )
      })
      watchForKill(animation)
    } catch (error) {
      slot.release()
      forgetAutomaticRegistration(animation)
      console.warn(
        `[backstage-gsap] Could not register an animation automatically: ${String(error)}`,
      )
    }
  }

  const considerAll = (animations: unknown[]) => {
    for (const animation of animations as GsapInternals[]) {
      seen.add(animation)
    }
    for (const animation of animations as GsapInternals[]) consider(animation)
  }

  const scanAll = () => {
    if (stopped) return
    const children = gsap.globalTimeline.getChildren(false, true, true)
    considerAll(children.filter((c) => !seen.has(c as object)))
  }

  const tick = () => {
    if (stopped) return
    // Without GSAP's linked-list fields, ask for the children (which copies them).
    if (!globalTimeline._last) {
      scanAll()
      return
    }
    // Walk the whole list: a tween that restarts moves to the end, so a new one
    // can sit anywhere. It is a pointer walk, so it stays cheap on every tick.
    let fresh: GsapInternals[] | undefined
    for (
      let c: GsapInternals | undefined = globalTimeline._last;
      c;
      c = c._prev
    ) {
      if (!seen.has(c)) (fresh ??= []).push(c)
    }
    if (fresh) considerAll(fresh.reverse())
  }

  // After the current block, so timelines have their children.
  queueMicrotask(scanAll)
  gsap.ticker.add(tick)

  return () => {
    if (stopped) return
    stopped = true
    gsap.ticker.remove(tick)
  }
}
