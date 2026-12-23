import {writeGsapChildTimings} from '@unseenco/backstage-shared/gsap/applyTimelineChildTiming'
import {readGsapAnimationVarsId} from '@unseenco/backstage-shared/gsap/gsapAnimationLabel'
import {
  isGsapTimeline,
  readGsapTimelineChildren,
} from '@unseenco/backstage-shared/gsap/introspectGsapTimelineChildren'
import {readGsapTweenVars} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import {
  hasEndlessCycle,
  hasInfiniteContent,
  isInfinite,
  readGsapCycle,
  readGsapDuration,
} from './gsapDuration'
import type {GsapTimed} from './gsapDuration'
import {readGsapParts} from './gsapParts'
import {ANIMATION_LIBRARY_DISPLAY_NAMES} from './libraryNames'
import {childrenOfThisBuild} from './timelineChildren'
import {holdLabelsToChildren} from './timelineLabels'
import type {
  AnimationLibraryAdapter,
  AnimationLibraryChildTiming,
  AnimationLibraryLabel,
} from './types'

/** How far before the wrap of an infinite animation the end state is shown. */
const INFINITE_END_MARGIN = 1e-4

/** GSAP rounds a timeline's time to 1e-7. */
const SAME_TIME_TOLERANCE = 1e-6

type GsapAnimation = {
  pause?: () => unknown
  duration?: () => number
  delay?: () => number
  totalTime?: (time?: number, suppressEvents?: boolean) => number
  time?: (time: number, suppressEvents?: boolean) => unknown
  progress?: (progress: number, suppressEvents?: boolean) => unknown
  render?: (time: number, suppressEvents: boolean, force: boolean) => unknown
  targets?: () => unknown[]
  /** Set on tweens with staggers or keyframes. */
  timeline?: GsapAnimation
  /** Truthy once a tween has read its start values. */
  _initted?: number
  /** Holds the `from` values of a `from()` or `fromTo()` that GSAP rendered on creation. */
  _startAt?: GsapAnimation | 0
  getChildren?: (
    nested: boolean,
    tweens: boolean,
    timelines: boolean,
  ) => unknown[]
}

function readTargets(target: unknown): unknown[] {
  const animation = target as GsapAnimation
  if (typeof animation.targets === 'function') {
    const targets = animation.targets()
    return Array.isArray(targets) ? targets : []
  }
  const tweens = animation.getChildren?.(true, true, false)
  if (!Array.isArray(tweens)) return []
  const targets = new Set<unknown>()
  for (const tween of tweens) {
    for (const t of (tween as GsapAnimation).targets?.() ?? []) targets.add(t)
  }
  return [...targets]
}

/** Every tween inside an animation, including those GSAP makes for staggers and keyframes. */
function flattenTweens(animation: GsapAnimation): GsapAnimation[] {
  const container = animation.timeline ?? animation
  const tweens = container.getChildren?.(true, true, false)
  if (!Array.isArray(tweens)) return [animation]
  return (tweens as GsapAnimation[]).flatMap(flattenTweens)
}

/**
 * Writes the start values of an animation that already sits at 0, last tween first
 * so the earliest one wins. A tween that has not played yet is not rendered itself,
 * because that would read its missing start or end values now instead of when it
 * plays. If it has `from` values, GSAP keeps those in a separate tween.
 */
function rewriteStart(animation: GsapAnimation): void {
  for (const tween of flattenTweens(animation).reverse()) {
    const start = tween._initted ? tween : tween._startAt
    if (start) start.render?.(0, true, true)
  }
}

function readLabels(target: unknown): AnimationLibraryLabel[] {
  const {labels} = target as {labels?: Record<string, number>}
  if (!labels || !isGsapTimeline(target)) return []
  return Object.entries(labels)
    .map(([name, time]) => ({name, time}))
    .sort((a, b) => a.time - b.time)
}

function writeChildTimings(
  target: unknown,
  timings: ReadonlyArray<AnimationLibraryChildTiming>,
  childById: ReadonlyMap<string, unknown>,
): boolean {
  const timeline = target as {labels: Record<string, number>}
  const readChildren = () => readGsapTimelineChildren(timeline)
  const children = childrenOfThisBuild(readChildren(), childById)
  const moveLabels = holdLabelsToChildren({
    timeline,
    readLabels: () => readLabels(timeline),
    readChildren,
    readInsertion: ({animation, localStart}) =>
      localStart - ((animation as GsapAnimation).delay?.() ?? 0),
    writeLabel: (name, seconds) => {
      timeline.labels[name] = seconds
    },
  })

  const isEndless = ({childId}: AnimationLibraryChildTiming) => {
    const child = children.get(childId)
    return !!child && hasEndlessCycle(child)
  }
  const ok = writeGsapChildTimings(
    timings.filter((timing) => !isEndless(timing)),
    children,
  )
  // `duration()` would squeeze forever into the new length, so change the speed.
  for (const timing of timings.filter(isEndless)) {
    const child = children.get(timing.childId) as GsapTimed & {
      timeScale(scale: number): unknown
      startTime(time: number): unknown
    }
    child.timeScale(readGsapCycle(child) / timing.localDuration)
    child.startTime(timing.localStart)
  }
  moveLabels()
  return ok
}

export const gsapAdapter: AnimationLibraryAdapter = {
  library: 'gsap',
  displayName: ANIMATION_LIBRARY_DISPLAY_NAMES.gsap,

  kindOf: (animation) => (isGsapTimeline(animation) ? 'timeline' : 'tween'),

  readId: readGsapAnimationVarsId,

  pause(animation) {
    ;(animation as GsapAnimation).pause?.()
  },

  readDuration: readGsapDuration,

  isInfinite: (animation) => isInfinite(animation as GsapTimed),

  seek(target, seconds, {callbacks}) {
    const animation = target as GsapAnimation
    let t = Math.max(seconds, 0)
    if (hasInfiniteContent(animation)) {
      // At the end an infinite repeat wraps to the start of its next cycle.
      t = Math.min(t, readGsapDuration(animation) - INFINITE_END_MARGIN)
    }
    const suppressEvents = !callbacks
    if (typeof animation.totalTime === 'function') {
      if (Math.abs(animation.totalTime() - t) > SAME_TIME_TOLERANCE) {
        animation.totalTime(t, suppressEvents)
      } else if (t === 0) {
        rewriteStart(animation)
      } else {
        // `totalTime()` ignores a seek to the current time, but another clip may
        // have written to the target since. A forced render would make a timeline's
        // finished children write out of order, so play it again from the start.
        animation.totalTime(0, true)
        animation.totalTime(t, true)
      }
    } else if (typeof animation.time === 'function') {
      animation.time(t, suppressEvents)
    } else {
      animation.progress?.(t / readGsapDuration(animation), suppressEvents)
    }
  },

  readTargets,

  readChildren: readGsapTimelineChildren,

  writeChildTimings,

  readLabels,

  readParts: readGsapParts,

  describe: readGsapTweenVars,
}
