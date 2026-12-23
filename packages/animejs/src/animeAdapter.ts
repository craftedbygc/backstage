import {
  createPartsCache,
  groupPartSteps,
  timeOfEasedProgress,
} from '@unseenco/backstage-shared/animationLibraries/partSteps'
import type {PartStep} from '@unseenco/backstage-shared/animationLibraries/partSteps'
import {childrenOfThisBuild} from '@unseenco/backstage-shared/animationLibraries/timelineChildren'
import {holdLabelsToChildren} from '@unseenco/backstage-shared/animationLibraries/timelineLabels'
import type {
  AnimationKind,
  AnimationLibraryAdapter,
  AnimationLibraryChild,
  AnimationLibraryChildTiming,
  AnimationLibraryLabel,
  AnimationLibraryPart,
  AnimationLibraryVarRow,
} from '@unseenco/backstage-shared/animationLibraries/types'
import {eases, engine} from 'animejs'
import {createEaseNamer} from './nameEase'
import type {AnimeEases} from './nameEase'
import {
  describeNativeProperties,
  readNativeAnimations,
  readNativeCycle,
  readNativeSteps,
  shortestDelay,
} from './waapiDetails'

/**
 * Anime.js is read through its instance fields, which differ between v4 and v5
 * (v5 keeps milliseconds in `_duration`, `_delay`, `_offset`; v4 keeps plain fields in
 * the current time unit), so instances are loosely typed here.
 */
type Anim = any

/** Anything with the control API Backstage needs: an animation, timeline, timer or WAAPI animation. */
export type AnimeAnimationLike = {
  pause(): unknown
  seek(time: number, muteCallbacks?: boolean): unknown
}

type EngineLike = {timeUnit: string}

/** A zero-length child (`call()`, `set()`) is not a clip. */
const MIN_CHILD_SECONDS = 1e-9
/** Reported for an animation with no length, so clips never get a zero length. */
const MIN_DURATION_SECONDS = 1e-3
/** An infinite animation is seeked this far short of its cycle end, so it does not wrap to the start. */
const SEEK_END_MARGIN_SECONDS = 1e-6
const MAX_FINITE_SECONDS = 1e9
/** Longest value to show in Studio's details panel. */
const MAX_VALUE_LENGTH = 60
/** Values of `_isOverridden` and `_composition` in v5. */
const V5_OVERRIDDEN_FOR_GOOD = 2
const V5_COMPOSITION_REPLACE = 0

const round = (n: number, digits = 6) => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

/** A morphed path has hundreds of numbers. */
const shorten = (text: string) =>
  text.length > MAX_VALUE_LENGTH
    ? `${text.slice(0, MAX_VALUE_LENGTH).trimEnd()}…`
    : text

const formatSeconds = (s: number) => `${round(s, 3)}s`

/**
 * Builds the adapter for the Anime.js instance behind `engine`. The engine is
 * only used to read the active time unit (`engine.timeUnit`), and `animeEases` to
 * name the eases of its animations.
 *
 * @internal Exported so tests can run it against both Anime.js majors.
 */
export function createAnimeAdapter(
  animeEngine: EngineLike,
  animeEases: AnimeEases = {},
): AnimationLibraryAdapter {
  const easeNamer = createEaseNamer(animeEases)
  const unitSeconds = () => (animeEngine.timeUnit === 's' ? 1 : 0.001)
  const isV5 = (a: Anim) => typeof a._duration === 'number'
  /** Private time fields (`_delay`, `_offset`, `_loopDelay`): ms in v5, the current unit in v4. */
  const internalSeconds = (a: Anim, value: number) =>
    value * (isV5(a) ? 0.001 : unitSeconds())
  const secondsToInternal = (a: Anim, seconds: number) =>
    seconds / (isV5(a) ? 0.001 : unitSeconds())

  const firstTween = (a: Anim): Anim => a._head
  /** A child made by `timeline.sync()`: an animation that seeks another one. */
  const syncedTarget = (a: Anim): Anim | undefined => {
    const tween = firstTween(a)
    return tween?.property === 'currentTime' &&
      typeof tween.target?.seek === 'function'
      ? tween.target
      : undefined
  }
  const resolve = (a: Anim): Anim => syncedTarget(a) ?? a
  const isTimeline = (a: Anim) =>
    typeof a.add === 'function' && typeof a.labels === 'object'

  /** Made by `waapi.animate()`. */
  const isWaapi = (a: Anim) => a.iterationDuration === undefined

  const rawTotalSeconds = (a: Anim) =>
    isWaapi(a)
      ? // Always milliseconds: `_duration` in v5, `duration` in v4.
        (a._duration ?? a.duration ?? 0) / 1000
      : (a.duration ?? 0) * unitSeconds()
  const isEffectivelyInfinite = (seconds: number) =>
    !Number.isFinite(seconds) || seconds >= MAX_FINITE_SECONDS

  /** Whether the animation itself repeats forever (a timeline's children are not asked). */
  const isInfinite = (a: Anim): boolean =>
    isWaapi(a)
      ? isEffectivelyInfinite(rawTotalSeconds(a))
      : a.iterationCount === Infinity

  /** Whether the end of the length we report is a point where the animation would wrap to its start. */
  const wrapsAtEnd = (a: Anim): boolean =>
    isInfinite(a) ||
    (isTimeline(a) &&
      rawChildren(a).some((child) => wrapsAtEnd(resolve(child))))

  const childStartSeconds = (child: Anim) =>
    internalSeconds(child, child._offset) +
    internalSeconds(child, child._delay) / (child.speed || 1)

  const readDuration = (a: Anim): number => {
    if (isWaapi(a)) {
      const total = rawTotalSeconds(a)
      if (!isEffectivelyInfinite(total)) {
        return Math.max(total, MIN_DURATION_SECONDS)
      }
      const native = readNativeAnimations(a.animations)
      return native.length
        ? Math.max(readNativeCycle(native), MIN_DURATION_SECONDS)
        : 1
    }
    const loopDelay = internalSeconds(a, a._loopDelay ?? 0)
    const count = a.iterationCount as number
    if (!isEffectivelyInfinite(rawTotalSeconds(a)) && !isInfinite(a)) {
      return Math.max(rawTotalSeconds(a), MIN_DURATION_SECONDS)
    }
    // A synced child of an infinite timeline: its target's cycle, scaled like the sync was.
    const synced = syncedTarget(a)
    if (synced) {
      const scale = a.duration / firstTween(a)._toNumber
      return (
        readDuration(synced) * (Number.isFinite(scale) && scale > 0 ? scale : 1)
      )
    }
    // Infinite, either its own loops or an infinite child that stretched a timeline to 1e12.
    let iteration = a.iterationDuration * unitSeconds()
    if (isEffectivelyInfinite(iteration)) {
      iteration = 0
      for (const child of rawChildren(a)) {
        iteration = Math.max(
          iteration,
          childStartSeconds(child) + readDuration(child) / (child.speed || 1),
        )
      }
    }
    const cycle = iteration + loopDelay
    const total =
      count === Infinity
        ? cycle * (a._alternate ? 2 : 1)
        : cycle * count - loopDelay
    return Math.max(total, MIN_DURATION_SECONDS)
  }

  const rawChildren = (tl: Anim): Anim[] => {
    const children: Anim[] = []
    for (let c = tl._head; c; c = c._next) children.push(c)
    return children
  }

  const kindOf = (animation: unknown): AnimationKind =>
    isTimeline(resolve(animation)) ? 'timeline' : 'tween'

  const readTargets = (animation: unknown): unknown[] => {
    const a = resolve(animation)
    if (!isTimeline(a)) return Array.isArray(a.targets) ? [...a.targets] : []
    const found = new Set<unknown>()
    for (const child of rawChildren(a)) {
      for (const target of readTargets(child)) found.add(target)
    }
    return [...found]
  }

  const readChildren = (animation: unknown): AnimationLibraryChild[] => {
    const timeline = resolve(animation)
    if (!isTimeline(timeline)) return []
    const children: AnimationLibraryChild[] = []
    rawChildren(timeline).forEach((child, index) => {
      if (rawTotalSeconds(child) <= MIN_CHILD_SECONDS) return
      const speed = child.speed || 1
      const inner = resolve(child)
      const author = [child.id, inner.id].find((id) => typeof id === 'string')
      const kind = isTimeline(inner)
        ? 'Timeline'
        : inner.iterationDuration !== undefined && !inner._head
          ? 'Timer'
          : 'Animation'
      children.push({
        // The sequencer tells a nested timeline by this prefix.
        childId: `${kind === 'Timeline' ? 'nested' : 'child'}_${index}`,
        label: author ?? `${kind} ${index + 1}`,
        localStart: childStartSeconds(child),
        localDuration: readDuration(child) / speed,
        animation: child,
      })
    })
    return children
  }

  /** Recomputes a timeline's length from its children, the way Anime.js v4 does on `add()`. */
  const updateV4TimelineDuration = (tl: Anim): boolean => {
    if (typeof tl._loopDelay !== 'number' || !tl.iterationCount) return false
    let iteration = 0
    for (const child of rawChildren(tl)) {
      iteration = Math.max(
        iteration,
        child._offset + child._delay + child.duration,
      )
    }
    tl.iterationDuration = iteration
    const total =
      (iteration + tl._loopDelay) * tl.iterationCount - tl._loopDelay
    tl.duration = (total === Infinity ? 1e12 : total) || 1e-11
    if (tl.parent) return updateV4TimelineDuration(tl.parent)
    return true
  }

  const writeChildTimings = (
    animation: unknown,
    timings: ReadonlyArray<AnimationLibraryChildTiming>,
    childById: ReadonlyMap<string, unknown>,
  ): boolean => {
    const tl: Anim = animation
    if (!isTimeline(tl)) return false
    const v5 = isV5(tl)
    if (v5 && typeof tl.updateDurationAndTakeovers !== 'function') return false

    const linkedChildren = childrenOfThisBuild(readChildren(tl), childById)
    const targets = timings.map((timing) => ({
      timing,
      child: linkedChildren.get(timing.childId) as Anim | undefined,
    }))
    for (const {timing, child} of targets) {
      if (
        !child ||
        typeof child.stretch !== 'function' ||
        typeof child._offset !== 'number' ||
        typeof child._delay !== 'number' ||
        !(timing.localDuration > MIN_CHILD_SECONDS)
      ) {
        return false
      }
    }

    const moveLabels = holdLabelsToChildren({
      timeline: tl,
      readLabels: () => readLabels(tl),
      readChildren: () => readChildren(tl),
      readInsertion: ({animation: child}) =>
        internalSeconds(child, (child as Anim)._offset),
      writeLabel: (name, seconds) => {
        // Labels are in the time unit, in v5 as well.
        tl.labels[name] = round(seconds / unitSeconds(), 7)
      },
    })

    for (const {timing, child} of targets) {
      const speed = child.speed || 1
      const current = readDuration(child) / speed
      // An infinite child is stretched by the same ratio, which scales its cycle.
      if (Math.abs(current - timing.localDuration) > MIN_CHILD_SECONDS) {
        child.stretch(child.duration * (timing.localDuration / current))
      }
      const offset = secondsToInternal(
        child,
        timing.localStart - internalSeconds(child, child._delay) / speed,
      )
      if (
        Math.abs(
          internalSeconds(child, offset) -
            internalSeconds(child, child._offset),
        ) > MIN_CHILD_SECONDS
      ) {
        child._offset = round(offset, 7)
      }
    }

    let updated = true
    if (v5) tl.updateDurationAndTakeovers()
    else updated = updateV4TimelineDuration(tl)
    moveLabels()
    return updated
  }

  /**
   * What the times of a synced child have to be multiplied by: `sync()` wraps it in an
   * animation, and that one is what gets stretched.
   */
  const syncScale = (a: Anim): number =>
    syncedTarget(a) ? readDuration(a) / readDuration(resolve(a)) : 1

  const readLabels = (animation: unknown): AnimationLibraryLabel[] => {
    const timeline = resolve(animation)
    if (!isTimeline(timeline)) return []
    const scale = syncScale(animation) * unitSeconds()
    return Object.entries(timeline.labels as Record<string, number>)
      .map(([name, time]) => ({name, time: time * scale}))
      .sort((a, b) => a.time - b.time)
  }

  /** A step per tween: Anime.js makes one per target, property and keyframe. */
  const readSteps = (a: Anim, cycle: number): PartStep[] => {
    const steps: PartStep[] = []
    // Turns a time in the cycle into the moment the playhead gets there.
    const ease = typeof a._ease === 'function' ? a._ease : undefined
    const toTime = (seconds: number) => {
      const reached = ease
        ? timeOfEasedProgress(ease, seconds / cycle) * cycle
        : seconds
      return a._reversed ? cycle - reached : reached
    }
    for (let tween = a._head; tween; tween = tween._next) {
      // `_changeDuration` is shorter where another tween takes the property.
      const length = internalSeconds(a, tween._updateDuration)
      const from = internalSeconds(a, tween._startTime)
      const x = toTime(from)
      const y = toTime(from + length)
      steps.push({
        target: tween.target,
        property: tween.property,
        start: Math.min(x, y),
        // A `set` has a length of almost 0, which the ease must not change.
        duration: length > MIN_CHILD_SECONDS ? Math.abs(y - x) : 0,
      })
    }
    return steps
  }

  const cachedParts = createPartsCache()

  const readParts = (animation: unknown): AnimationLibraryPart[] => {
    const a = resolve(animation)
    if (isTimeline(a) || !Array.isArray(a.targets)) return []
    const scale = syncScale(animation)
    let tweens = 0
    for (let tween = a._head; tween; tween = tween._next) tweens++
    const key = [
      scale,
      rawTotalSeconds(a),
      a.iterationDuration,
      a._reversed,
      isWaapi(a) ? a.animations?.length : tweens,
    ]
    return cachedParts(animation as object, key, () => {
      const cycle = isWaapi(a) ? 0 : a.iterationDuration * unitSeconds()
      const {steps, span} = isWaapi(a)
        ? readNativeSteps(readNativeAnimations(a.animations))
        : {steps: readSteps(a, cycle), span: {start: 0, end: cycle}}
      return groupPartSteps(
        a.targets,
        steps.map((step) => ({
          ...step,
          start: step.start * scale,
          duration: step.duration * scale,
        })),
        {start: span.start * scale, end: span.end * scale},
      )
    })
  }

  const formatTweenValue = (tween: Anim, which: 'from' | 'to'): string => {
    const numbers = which === 'from' ? tween._fromNumbers : tween._toNumbers
    const number = which === 'from' ? tween._fromNumber : tween._toNumber
    switch (tween._valueType) {
      case 2: {
        const [r, g, b, a] = numbers as number[]
        const rgb = [r, g, b].map((n) => Math.round(n)).join(', ')
        return a === 1 ? `rgb(${rgb})` : `rgba(${rgb}, ${round(a, 3)})`
      }
      case 3: {
        const strings = tween._strings as string[]
        const text =
          strings[0] +
          (numbers as number[])
            .map((n, i) => `${round(n, 4)}${strings[i + 1] ?? ''}`)
            .join('')
        return shorten(text)
      }
      default:
        return `${round(number, 4)}${tween._unit ?? ''}`
    }
  }

  /** `0 → 100px` per property; keyframes continue the chain. */
  const describeTweens = (a: Anim): AnimationLibraryVarRow[] => {
    const chains = new Map<string, Map<unknown, string[]>>()
    for (let tween = a._head; tween; tween = tween._next) {
      const byTarget =
        chains.get(tween.property) ??
        chains.set(tween.property, new Map()).get(tween.property)!
      const chain = byTarget.get(tween.target)
      if (chain) {
        chain.push(formatTweenValue(tween, 'to'))
      } else {
        byTarget.set(tween.target, [
          formatTweenValue(tween, 'from'),
          formatTweenValue(tween, 'to'),
        ])
      }
    }
    return [...chains].map(([property, byTarget]) => {
      const values = new Set([...byTarget.values()].map((c) => c.join(' → ')))
      return {
        key: property,
        displayValue: values.size === 1 ? [...values][0]! : 'varies by target',
      }
    })
  }

  /** The one name all of them have. */
  const commonEase = (names: string[]): string =>
    new Set(names).size > 1 ? 'varies' : names[0]!

  const loopRows = (iterations: number): AnimationLibraryVarRow[] =>
    iterations === Infinity
      ? [{key: 'loop', displayValue: 'infinite'}]
      : iterations > 1
        ? [{key: 'loop', displayValue: String(iterations - 1)}]
        : []

  const speedRows = (a: Anim): AnimationLibraryVarRow[] =>
    a.speed && a.speed !== 1
      ? [{key: 'speed', displayValue: String(round(a.speed, 4))}]
      : []

  const describeWaapi = (a: Anim): AnimationLibraryVarRow[] => {
    const native = readNativeAnimations(a.animations)
    // Like Anime.js' own animations: the first delay is not part of the duration.
    const delay = shortestDelay(native)
    const rows: AnimationLibraryVarRow[] = [
      ...describeNativeProperties(native, shorten),
      {
        key: 'duration',
        displayValue: formatSeconds(
          Math.max(readDuration(a) - delay, MIN_DURATION_SECONDS),
        ),
      },
    ]
    const [first] = native
    if (!first) return rows
    if (delay) rows.push({key: 'delay', displayValue: formatSeconds(delay)})
    rows.push({
      key: 'ease',
      displayValue: commonEase(native.map((n) => easeNamer.ofCss(n.easing))),
    })
    rows.push(...loopRows(first.iterations))
    if (first.alternates) rows.push({key: 'alternate', displayValue: 'true'})
    if (first.startsReversed) {
      rows.push({key: 'reversed', displayValue: 'true'})
    }
    rows.push(...speedRows(a))
    return rows
  }

  const describe = (animation: unknown): AnimationLibraryVarRow[] => {
    const a = resolve(animation)
    if (isWaapi(a)) return describeWaapi(a)
    const rows: AnimationLibraryVarRow[] = []
    const timeline = isTimeline(a)
    if (!timeline && a._head) rows.push(...describeTweens(a))

    rows.push({key: 'duration', displayValue: formatSeconds(readDuration(a))})

    const delay = internalSeconds(a, a._delay ?? 0)
    if (!timeline && delay) {
      rows.push({key: 'delay', displayValue: formatSeconds(delay)})
    }
    if (!timeline && a._head) {
      const names: string[] = []
      for (let tween = a._head; tween; tween = tween._next) {
        names.push(easeNamer.ofFunction(tween._ease))
      }
      rows.push({key: 'ease', displayValue: commonEase(names)})
    }
    if (a._ease) {
      rows.push({
        key: 'playbackEase',
        displayValue: easeNamer.ofFunction(a._ease),
      })
    }
    rows.push(...loopRows(a.iterationCount))
    if (a._loopDelay) {
      rows.push({
        key: 'loopDelay',
        displayValue: formatSeconds(internalSeconds(a, a._loopDelay)),
      })
    }
    if (a._alternate) rows.push({key: 'alternate', displayValue: 'true'})
    if (a._reverse) rows.push({key: 'reversed', displayValue: 'true'})
    rows.push(...speedRows(a))
    const labels = readLabels(a)
    if (labels.length) {
      rows.push({
        key: 'labels',
        displayValue: labels
          .map(({name, time}) => `${name} ${formatSeconds(time)}`)
          .join(', '),
      })
    }
    return rows
  }

  /** Where each animation was last seeked, in seconds. */
  const lastSeek = new WeakMap<object, number>()

  /**
   * When a newer animation takes a property, v5 stops the older one from writing
   * it. Seeking the older one takes the property back, but only if it had lost all
   * of them (Anime.js then marks it as cancelled). Clips often share just one
   * property, so give those the same mark.
   */
  const reclaimProperties = (a: Anim): void => {
    const parts = isTimeline(a) ? rawChildren(a) : [a]
    for (const part of parts) {
      const synced = syncedTarget(part)
      if (synced) reclaimProperties(synced)
      for (let tween = firstTween(part); tween; tween = tween._next) {
        if (
          tween._isOverridden === V5_OVERRIDDEN_FOR_GOOD &&
          tween._composition === V5_COMPOSITION_REPLACE
        ) {
          a._cancelled = 1
          break
        }
      }
    }
  }

  return {
    library: 'animejs',
    displayName: 'Anime.js',
    kindOf,
    readId: (animation) => {
      const id = (animation as Anim).id
      return typeof id === 'string' ? id : undefined
    },
    pause: (animation) => {
      ;(animation as AnimeAnimationLike).pause()
    },
    readDuration: (animation) => readDuration(animation as Anim),
    isInfinite: (animation) => isInfinite(resolve(animation)),
    seek: (animation, seconds, {callbacks}) => {
      const a = animation as Anim
      const total = readDuration(a)
      const end = wrapsAtEnd(a) ? total - SEEK_END_MARGIN_SECONDS : total
      // Seeking resumes an animation that was playing.
      if (a.paused === false) a.pause()
      if (isV5(a)) reclaimProperties(a)
      const time = Math.min(Math.max(seconds, 0), end)
      const isRepeat = (lastSeek.get(a) ?? 0) === time
      if (isRepeat) {
        // Anime.js skips values that did not change, but another clip may have
        // written to the target since: leave this time and come back.
        a.seek((time > 0 ? 0 : end) / unitSeconds(), true)
      }
      a.seek(time / unitSeconds(), isRepeat || !callbacks)
      lastSeek.set(a, time)
    },
    readTargets,
    readChildren,
    writeChildTimings,
    readLabels,
    readParts,
    describe,
  }
}

/** The adapter for the `animejs` package the app has installed. */
export const animeAdapter = createAnimeAdapter(engine, eases)
