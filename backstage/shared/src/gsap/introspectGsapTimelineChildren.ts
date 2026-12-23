import {readGsapCycle} from '@unseenco/backstage-shared/animationLibraries/gsapDuration'
import type {AnimationLibraryChild} from '@unseenco/backstage-shared/animationLibraries/types'

type TimelineLike = {
  getChildren?: (
    nested: boolean,
    tweens: boolean,
    timelines: boolean,
  ) => unknown[]
}

type DirectChildren = {tweens: unknown[]; timelines: unknown[]}

/** Direct children, split by kind. A child that has `getChildren` is a timeline. */
function readDirectChildren(animation: unknown): DirectChildren {
  const raw = (animation as TimelineLike).getChildren?.(false, true, true)
  const result: DirectChildren = {tweens: [], timelines: []}
  if (!Array.isArray(raw)) return result
  for (const child of raw) {
    const isTimeline = typeof (child as TimelineLike).getChildren === 'function'
    ;(isTimeline ? result.timelines : result.tweens).push(child)
  }
  return result
}

/** True when the animation has direct child tweens or timelines. */
export function isGsapTimeline(animation: unknown): boolean {
  const {tweens, timelines} = readDirectChildren(animation)
  return tweens.length + timelines.length > 0
}

function childLabel(child: unknown, fallback: string): string {
  const id = (child as {vars?: {id?: string}}).vars?.id
  return typeof id === 'string' && id.length > 0 ? id : fallback
}

function readChildLocalTiming(child: unknown): {
  localStart: number
  localDuration: number
} {
  const tween = child as {
    startTime?: () => number
    duration?: () => number
    timeScale?: () => number
    endTime?: () => number
  }
  const localStart =
    typeof tween.startTime === 'function' ? tween.startTime() : 0
  // `duration()` ignores timeScale, which is how a timeline's `duration(d)` stretches it.
  let localDuration = readGsapCycle(tween) / Math.abs(tween.timeScale?.() || 1)
  if (localDuration <= 0 && typeof tween.endTime === 'function') {
    localDuration = Math.max(tween.endTime() - localStart, 0.01)
  }
  return {
    localStart: Math.max(localStart, 0),
    localDuration: Math.max(localDuration, 0.01),
  }
}

/**
 * Direct children of a GSAP timeline, ordered by start. Tween ids are
 * `child_<index among direct tweens>` (saved projects rely on them); nested
 * timelines are `nested_<index among direct timelines>`.
 */
export function readGsapTimelineChildren(
  animation: unknown,
): AnimationLibraryChild[] {
  const {tweens, timelines} = readDirectChildren(animation)
  const children: AnimationLibraryChild[] = []
  tweens.forEach((child, index) => {
    children.push({
      childId: `child_${index}`,
      label: childLabel(child, `Tween ${index + 1}`),
      ...readChildLocalTiming(child),
      animation: child,
    })
  })
  timelines.forEach((child, index) => {
    children.push({
      childId: `nested_${index}`,
      label: childLabel(child, `Timeline ${index + 1}`),
      ...readChildLocalTiming(child),
      animation: child,
    })
  })
  return children.sort((a, b) => a.localStart - b.localStart)
}
