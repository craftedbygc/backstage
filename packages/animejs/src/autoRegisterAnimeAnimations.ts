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
import {listAnimationEntries} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import * as anime from 'animejs'
import type {AnimeAnimationLike} from './animeAdapter'
import {getBackstageAnimeConfig} from './config'
import {registerAnimeAnimation} from './registerAnimeAnimation'

/** Options for {@link autoRegisterAnimeAnimations}. */
export type AutoRegisterAnimeAnimationsOptions = {
  /**
   * Narrows what is registered, on top of the default rule (only animations
   * created paused). Called once per animation, after its timeline children
   * were added. Return `false` to leave an animation alone.
   */
  filter?: (animation: AnimeAnimationLike) => boolean
  /** Override namespace from {@link configureBackstageAnime}. */
  namespace?: string
  /**
   * Run the animations' own callbacks while the sequence plays them. Off by
   * default; see {@link RegisterAnimeAnimationOptions.callbacks}.
   */
  callbacks?: boolean
}

/** The parts of the `animejs` module that auto-registration uses. */
export type AnimeModuleLike = {
  globals?: {editor: unknown}
  animate: (targets: unknown, params?: unknown) => unknown
  createTimeline: (params?: unknown) => unknown
}

type Subscriber = {
  sheet: ISheet
  options: AutoRegisterAnimeAnimationsOptions
  active: boolean
}

type EditorHook = {
  addAnimation(targets: unknown, params: unknown): unknown
  addTimeline(params: unknown): unknown
  addTimelineSync(...args: unknown[]): unknown
  createTweak(result: unknown): unknown
}

type Internals = AnimeAnimationLike & {
  _autoplay?: unknown
  _cancelled?: unknown
  cancel?: (...args: unknown[]) => unknown
  revert?: (...args: unknown[]) => unknown
  _head?: Internals
  _next?: Internals
  parent?: unknown
  id?: unknown
  targets?: unknown
  property?: unknown
  add?: unknown
  labels?: unknown
}

/**
 * A newer animation on the same property cancels an older one (v5 flags its tweens
 * `_isOverridden`, v4 `_isOverlapped`). That is not the app ending it: the older
 * animation keeps working as a clip, so it is told apart from a real cancel.
 */
function isTakenOver(animation: Internals): boolean {
  let tweens = 0
  const visit = (a: Internals): boolean => {
    for (let c = a._head; c; c = c._next) {
      if (typeof c.property === 'string') {
        tweens++
        const tween = c as Internals & {
          _isOverridden?: number
          _isOverlapped?: number
        }
        if (!tween._isOverridden && !tween._isOverlapped) return false
      } else if (!visit(c)) {
        return false
      }
    }
    return true
  }
  return visit(animation) && tweens > 0
}

/** Animations that the app cancelled or reverted for real. */
const ended = new WeakSet<object>()
const watched = new WeakSet<object>()

/**
 * Watches `cancel()` and `revert()` on one animation: a real end releases its
 * automatic registration, so code that runs again gets its old name back. The
 * wrappers hold no reference to the animation or the sheet.
 */
function watchForEnd(animation: Internals): void {
  if (watched.has(animation)) return
  watched.add(animation)
  const end = (self: object) => {
    ended.add(self)
    releaseAutomaticRegistration(self)
  }
  const cancel = animation.cancel
  if (typeof cancel === 'function') {
    animation.cancel = function (this: Internals, ...args: unknown[]) {
      const result = cancel.apply(this, args)
      if (!isTakenOver(this)) end(this)
      return result
    }
  }
  const revert = animation.revert
  if (typeof revert === 'function') {
    animation.revert = function (this: Internals, ...args: unknown[]) {
      const result = revert.apply(this, args)
      end(this)
      return result
    }
  }
}

function readChildren(animation: Internals): Internals[] {
  const children: Internals[] = []
  for (let c = animation._head; c; c = c._next) children.push(c)
  return children
}

function collectTargetsAndProps(animation: Internals): {
  targets: unknown[]
  props: string[]
  isTimeline: boolean
} {
  const targets: unknown[] = []
  const props: string[] = []
  const visit = (a: Internals) => {
    if (Array.isArray(a.targets)) targets.push(...a.targets)
    for (let tween = a._head; tween; tween = tween._next) {
      if (typeof tween.property === 'string') props.push(tween.property)
    }
  }
  const isTimeline =
    typeof animation.add === 'function' && typeof animation.labels === 'object'
  if (isTimeline) {
    for (const child of readChildren(animation)) visit(child)
  } else {
    visit(animation)
  }
  return {targets, props, isTimeline}
}

/**
 * Creates the auto-registration function for one copy of the `animejs` module.
 * @internal exported for tests, which run it on both majors.
 */
export function createAnimeAutoRegistrar(module: AnimeModuleLike) {
  const subscribers: Subscriber[] = []
  const synced = new WeakSet<object>()
  const warned = new Set<string>()
  let hook: EditorHook | undefined

  const warnOnce = (key: string, message: string): void => {
    if (warned.has(key)) return
    warned.add(key)
    console.warn(`[backstage-animejs] ${message}`)
  }

  const buildWithoutEditor = (create: () => unknown): unknown => {
    const globals = module.globals!
    const saved = globals.editor
    globals.editor = null
    try {
      return create()
    } finally {
      globals.editor = saved
    }
  }

  const consider = (animation: Internals, params: unknown) => {
    // Reverted or cancelled for real in the meantime. One that a newer animation took over still counts.
    if (ended.has(animation)) return
    if (animation._cancelled && !isTakenOver(animation)) return
    // Only animations created paused, which excludes `autoplay: onScroll()`.
    const autoplay =
      animation._autoplay !== undefined
        ? animation._autoplay
        : (params as {autoplay?: unknown} | undefined)?.autoplay
    if (autoplay !== false) return
    // Added to a timeline after creation, or synced into one.
    if (animation.parent || synced.has(animation)) return
    if (isAutomaticallyRegistered(animation)) return
    if (listAnimationEntries().some((e) => e.animation === animation)) return

    for (const subscriber of [...subscribers]) {
      if (!subscriber.active) continue
      if (
        subscriber.options.filter &&
        !subscriber.options.filter(animation as AnimeAnimationLike)
      ) {
        continue
      }
      if (registerOnSheet(animation, subscriber)) return
    }
  }

  const registerOnSheet = (
    animation: Internals,
    subscriber: Subscriber,
  ): boolean => {
    const {sheet, options} = subscriber
    const namespace =
      options.namespace ?? getBackstageAnimeConfig().namespace ?? 'Anime.js'
    const {targets, props, isTimeline} = collectTargetsAndProps(animation)
    const base = buildAutoBaseName({
      id: typeof animation.id === 'string' ? animation.id : undefined,
      targets,
      props,
      isTimeline,
    })
    const scope = `${JSON.stringify(privateAPI(sheet).address)}|${namespace}`
    const slot = allocateAutoName(scope, base)
    try {
      const {id} = runAsAutomaticRegistration(() =>
        registerAnimeAnimation(animation, sheet, {
          label: slot.name,
          namespace: options.namespace,
          callbacks: options.callbacks,
        }),
      )
      const objectKey = `${namespace} / ${slot.name}`
      trackAutomaticRegistration(animation, () => {
        slot.release()
        removeAutoRegisteredObject(sheet, privateAPI(sheet), id, objectKey)
      })
      return true
    } catch (error) {
      slot.release()
      forgetAutomaticRegistration(animation)
      warnOnce(
        'register-failed',
        `Could not register an animation automatically: ${String(error)}`,
      )
      return false
    }
  }

  const schedule = (result: unknown, params: unknown) => {
    const animation = result as Internals
    if (animation && typeof animation === 'object') watchForEnd(animation)
    queueMicrotask(() => {
      if (subscribers.length === 0) return
      consider(animation, params)
    })
    return result
  }

  const install = (): boolean => {
    if (hook) return true
    const globals = module.globals
    if (!globals || !('editor' in globals)) {
      warnOnce(
        'no-hook',
        'This version of Anime.js has no globals.editor hook, so animations cannot be registered automatically. Register them with registerAnimeAnimation().',
      )
      return false
    }
    if (globals.editor) {
      warnOnce(
        'slot-taken',
        'Anime.js globals.editor is already in use (Anime.js own editor?), so animations are not registered automatically. Register them with registerAnimeAnimation().',
      )
      return false
    }
    const ours: EditorHook = {
      addAnimation: (targets, params) =>
        schedule(
          buildWithoutEditor(() => module.animate(targets, params)),
          params,
        ),
      addTimeline: (params) =>
        schedule(
          buildWithoutEditor(() => module.createTimeline(params)),
          params,
        ),
      // timeline.sync(animation) drives the animation from the timeline: it is part of that timeline, not a clip of its own.
      // v5 passes (target, params, position, timeline, build) and runs build itself; v4 passes (target, position, id) and takes the position back.
      addTimelineSync: (...args) => {
        const target = args[0]
        for (const t of Array.isArray(target) ? target : [target]) {
          if (typeof t !== 'object' || t === null) continue
          synced.add(t)
          releaseAutomaticRegistration(t)
        }
        if (typeof args[4] === 'function')
          return (args[4] as (p: unknown) => unknown)(args[2])
        return args[1]
      },
      // Anime.js calls this unconditionally for eases, stagger and random while an editor is set.
      createTweak: (result) => result,
    }
    hook = ours
    globals.editor = ours
    return true
  }

  const uninstall = () => {
    if (!hook) return
    const globals = module.globals!
    // Leave the slot alone if something else took it over since.
    if (globals.editor === hook) globals.editor = null
    hook = undefined
  }

  return function autoRegister(
    sheet: ISheet,
    options: AutoRegisterAnimeAnimationsOptions = {},
  ): () => void {
    if (!install()) return () => {}
    const subscriber: Subscriber = {
      sheet,
      options,
      active: true,
    }
    subscribers.push(subscriber)
    return () => {
      if (!subscriber.active) return
      subscriber.active = false
      const index = subscribers.indexOf(subscriber)
      if (index >= 0) subscribers.splice(index, 1)
      if (subscribers.length === 0) uninstall()
    }
  }
}

let autoRegister: ReturnType<typeof createAnimeAutoRegistrar> | undefined

/**
 * Registers Anime.js animations on `sheet` as they are created, so you do not
 * call {@link registerAnimeAnimation} for each one. Opt in by calling it once at
 * startup, before the animations are created, and pair it with
 * {@link attachAnimeSequenceBridge}.
 *
 * Only animations and timelines created paused (`autoplay: false`) are taken,
 * because registering an animation pauses it. These are left alone: animations
 * driven by scroll (`autoplay: onScroll()`), children of timelines, and ones you
 * registered by hand (a later hand registration replaces the automatic one).
 * `createTimer()` and `waapi.animate()` have no hook: register them by hand.
 *
 * Give animations an `id`: it becomes their name, and Studio finds placed clips
 * again by name. Without one the name comes from the target and the animated
 * properties (`.box x, rotate`), with ` 2`, ` 3` for repeats in creation order,
 * so it changes when that code does.
 *
 * It uses Anime.js' undocumented `globals.editor` hook, the slot Anime.js' own
 * editor uses. If the slot is taken, or this Anime.js version has no hook, it
 * logs one warning and does nothing. It works in production builds too: clips
 * placed in Studio need their animation registered to play there.
 *
 * @param sheet - The sheet to register the animations on.
 * @param options - See {@link AutoRegisterAnimeAnimationsOptions}.
 * @returns `stop()`: animations created after it are not picked up. What was
 * registered stays.
 *
 * @example
 * ```ts
 * import {animate} from 'animejs'
 * import {getProject} from '@unseenco/backstage'
 * import {
 *   attachAnimeSequenceBridge,
 *   autoRegisterAnimeAnimations,
 * } from '@unseenco/backstage/animejs'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachAnimeSequenceBridge(sheet)
 * autoRegisterAnimeAnimations(sheet)
 * animate('.box', {x: 100, autoplay: false, id: 'box-move'})
 * ```
 */
export function autoRegisterAnimeAnimations(
  sheet: ISheet,
  options?: AutoRegisterAnimeAnimationsOptions,
): () => void {
  // Created on first use, and only member accesses of the namespace, so a bundle
  // that never calls this function keeps none of Anime.js for it.
  autoRegister ??= createAnimeAutoRegistrar({
    globals: anime.globals,
    animate: anime.animate as AnimeModuleLike['animate'],
    createTimeline: anime.createTimeline as AnimeModuleLike['createTimeline'],
  })
  return autoRegister(sheet, options)
}
