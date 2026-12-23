import {describeTargets} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import type {AnimationLibraryPart} from './types'

/** One stretch of time in which a tween animates one property of one target. */
export type PartStep = {
  target: unknown
  property: string
  /** Seconds from the start of the tween's first cycle. */
  start: number
  duration: number
}

type Segments = AnimationLibraryPart['segments']

/** A shorter step only sets a value. */
const MIN_STEP_SECONDS = 1e-6

const round = (seconds: number) => Math.round(seconds * 1e6) / 1e6

const timingOf = (segments: Segments) =>
  segments.map((s) => `${s.start}:${s.duration}`).join('|')

/** `div.box 1`, `div.box 2` when several targets have the same name. */
function nameTargets(targets: ReadonlyArray<unknown>): string[] {
  const names = describeTargets([...targets]).map((t) => t.label)
  const total = new Map<string, number>()
  for (const name of names) total.set(name, (total.get(name) ?? 0) + 1)
  const seen = new Map<string, number>()
  return names.map((name) => {
    if (total.get(name) === 1) return name
    const index = (seen.get(name) ?? 0) + 1
    seen.set(name, index)
    return `${name} ${index}`
  })
}

/**
 * Groups a tween's steps into as few parts as show its timing: one per target when
 * only targets differ (a stagger), one per property when only properties differ or
 * when all run through the same keyframes, else one for each pair.
 *
 * @param targets - The tween's targets. Steps of other targets are ignored.
 * @param span - When a tween with nothing to show starts and ends.
 */
export function groupPartSteps(
  targets: ReadonlyArray<unknown>,
  steps: Iterable<PartStep>,
  span: {start: number; end: number},
): AnimationLibraryPart[] {
  const uniqueTargets = [...new Set(targets)]
  const byTarget = new Map<unknown, Map<string, Segments>>(
    uniqueTargets.map((target) => [target, new Map()]),
  )
  /** Every property, with the first target's segments. */
  const byProperty = new Map<string, Segments>()
  for (const {target, property, start, duration} of steps) {
    if (!(duration > MIN_STEP_SECONDS)) continue
    const properties = byTarget.get(target)
    if (!properties) continue
    let segments = properties.get(property)
    if (!segments) {
      segments = []
      properties.set(property, segments)
      if (!byProperty.has(property)) byProperty.set(property, segments)
    }
    segments.push({start: round(start), duration: round(duration)})
  }

  let targetsDiffer = false
  let propertiesDiffer = false
  const propertyTiming = new Map<string, string>()
  let first: Segments | undefined
  for (const properties of byTarget.values()) {
    let targetTiming: string | undefined
    for (const [property, segments] of properties) {
      first ??= segments
      segments.sort((a, b) => a.start - b.start)
      const timing = timingOf(segments)
      targetTiming ??= timing
      if (timing !== targetTiming) propertiesDiffer = true
      const known = propertyTiming.get(property)
      if (known === undefined) propertyTiming.set(property, timing)
      else if (known !== timing) targetsDiffer = true
    }
  }
  if (!first) return []

  if (!targetsDiffer && !propertiesDiffer) {
    const {start, duration} = first[0]!
    const runsTogether =
      first.length === 1 &&
      Math.abs(start - span.start) < MIN_STEP_SECONDS * 10 &&
      Math.abs(start + duration - span.end) < MIN_STEP_SECONDS * 10
    if (runsTogether) return []
  }

  if (!targetsDiffer) {
    return [...byProperty].map(([property, segments]) => ({
      partId: `prop_${property}`,
      label: property,
      ...(uniqueTargets.length === 1 ? {target: uniqueTargets[0]} : {}),
      segments,
    }))
  }

  const names = nameTargets(uniqueTargets)
  return uniqueTargets.flatMap((target, index) => {
    const tracks = [...byTarget.get(target)!]
    const part = ([property, segments]: [string, Segments]) =>
      propertiesDiffer
        ? {
            partId: `target_${index}.prop_${property}`,
            label: `${names[index]} ${property}`,
            target,
            segments,
          }
        : {
            partId: `target_${index}`,
            label: names[index]!,
            target,
            segments,
          }
    return (propertiesDiffer ? tracks : tracks.slice(0, 1)).map(part)
  })
}

const EASE_SCAN_STEPS = 200

/**
 * How far into an eased stretch of time (0 to 1) its content has got to `progress`
 * for the first time. The inverse of `ease`, also for one that overshoots.
 */
export function timeOfEasedProgress(
  ease: (time: number) => number,
  progress: number,
): number {
  if (progress <= 0) return 0
  if (progress >= 1) return 1
  let low = 0
  let high = 1
  for (let i = 1; i <= EASE_SCAN_STEPS; i++) {
    if (ease(i / EASE_SCAN_STEPS) >= progress) {
      low = (i - 1) / EASE_SCAN_STEPS
      high = i / EASE_SCAN_STEPS
      break
    }
  }
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2
    if (ease(middle) >= progress) high = middle
    else low = middle
  }
  return high
}

/**
 * Remembers parts per animation instance for as long as `key` stays the same, so they
 * can be read on every Studio render. The key must change when the timing does.
 */
export function createPartsCache() {
  const cache = new WeakMap<
    object,
    {key: ReadonlyArray<unknown>; parts: AnimationLibraryPart[]}
  >()
  return (
    animation: object,
    key: ReadonlyArray<unknown>,
    read: () => AnimationLibraryPart[],
  ): AnimationLibraryPart[] => {
    const cached = cache.get(animation)
    if (
      cached &&
      cached.key.length === key.length &&
      cached.key.every((value, i) => Object.is(value, key[i]))
    ) {
      return cached.parts
    }
    const parts = read()
    cache.set(animation, {key, parts})
    return parts
  }
}
