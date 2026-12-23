import {parseCssEasing} from '@unseenco/backstage-shared/animationLibraries/cssEasing'
import {timeOfEasedProgress} from '@unseenco/backstage-shared/animationLibraries/partSteps'
import type {PartStep} from '@unseenco/backstage-shared/animationLibraries/partSteps'

/** Without one at 0 (or 1), the property starts (or ends) at the element's own value. */
type Keyframes = Array<{offset: number; value: string}>

/** One native animation: `waapi.animate()` makes one per target and property. */
export type NativeAnimation = {
  target: unknown
  properties: Map<string, Keyframes>
  /** Seconds. */
  delay: number
  duration: number
  iterations: number
  alternates: boolean
  startsReversed: boolean
  easing: string
}

const KEYFRAME_OPTIONS = new Set([
  'offset',
  'computedOffset',
  'easing',
  'composite',
])

/** Anime.js animates `x` or `rotateY` through a custom property, `--translateX`. */
const TRANSFORM_PROPERTY =
  /^--(?=(translate|rotate|scale|skew)[XYZ]?$|perspective$)/

/** Reads the native animations behind a `waapi.animate()` animation. */
export function readNativeAnimations(animations: unknown): NativeAnimation[] {
  if (!Array.isArray(animations)) return []
  return (animations as Array<Partial<Animation>>).flatMap((animation) => {
    const effect = animation.effect as KeyframeEffect | null | undefined
    const timing = effect?.getTiming?.()
    if (!effect || !timing) return []

    const properties = new Map<string, Keyframes>()
    for (const keyframe of effect.getKeyframes?.() ?? []) {
      for (const [key, value] of Object.entries(keyframe)) {
        if (KEYFRAME_OPTIONS.has(key) || value === undefined) continue
        const name = key.replace(TRANSFORM_PROPERTY, '')
        const values = properties.get(name) ?? []
        values.push({offset: keyframe.computedOffset, value: String(value)})
        properties.set(name, values)
      }
    }
    return {
      target: effect.target,
      properties,
      delay: (timing.delay ?? 0) / 1000,
      duration: (Number(timing.duration) || 0) / 1000,
      iterations: timing.iterations ?? 1,
      alternates: String(timing.direction).startsWith('alternate'),
      startsReversed: String(timing.direction).endsWith('reverse'),
      easing: timing.easing ?? 'linear',
    }
  })
}

export const shortestDelay = (animations: NativeAnimation[]): number =>
  animations.length ? Math.min(...animations.map((a) => a.delay)) : 0

/** Seconds until the end of the first cycle, there and back when it alternates. */
export const readNativeCycle = (animations: NativeAnimation[]): number =>
  Math.max(
    0,
    ...animations.map((a) => a.delay + a.duration * (a.alternates ? 2 : 1)),
  )

/**
 * When each property runs, and when a tween with nothing to show would start and end.
 * Native animations repeat on their own, so when they differ in timing there is no
 * shared cycle: each then gets one step over all its repeats, or over the first one
 * when it repeats forever.
 */
export function readNativeSteps(animations: NativeAnimation[]): {
  steps: PartStep[]
  span: {start: number; end: number}
} {
  const first = animations[0]
  const shareCycle = animations.every(
    (a) => a.delay === first!.delay && a.duration === first!.duration,
  )
  const lengthOf = (a: NativeAnimation) =>
    shareCycle || !Number.isFinite(a.iterations)
      ? a.duration
      : a.duration * a.iterations

  const steps = animations.flatMap((animation) => {
    const {target, delay, duration, easing, startsReversed} = animation
    const length = lengthOf(animation)
    if (length !== duration) {
      return [...animation.properties.keys()].map((property) => ({
        target,
        property,
        start: delay,
        duration: length,
      }))
    }
    const ease = parseCssEasing(easing)
    const toTime = (offset: number) => {
      const passed = ease ? timeOfEasedProgress(ease, offset) : offset
      return delay + duration * (startsReversed ? 1 - passed : passed)
    }
    return [...animation.properties].flatMap(([property, keyframes]) => {
      const offsets = [...new Set([0, ...keyframes.map((k) => k.offset), 1])]
      return offsets.slice(1).map((offset, i) => {
        const a = toTime(offsets[i]!)
        const b = toTime(offset)
        return {
          target,
          property,
          start: Math.min(a, b),
          duration: Math.abs(b - a),
        }
      })
    })
  })
  return {
    steps,
    span: {
      start: shortestDelay(animations),
      end: Math.max(0, ...animations.map((a) => a.delay + lengthOf(a))),
    },
  }
}

/** `0 → 100px` per property; without a `from`, `→ 100px`. */
export function describeNativeProperties(
  animations: NativeAnimation[],
  formatValue: (value: string) => string,
): Array<{key: string; displayValue: string}> {
  const byProperty = new Map<string, Set<string>>()
  for (const {properties} of animations) {
    for (const [property, keyframes] of properties) {
      const values = keyframes.map((k) => formatValue(k.value)).join(' → ')
      const all = byProperty.get(property) ?? new Set()
      byProperty.set(
        property,
        all.add(keyframes[0]!.offset > 0 ? `→ ${values}` : values),
      )
    }
  }
  return [...byProperty].map(([key, values]) => ({
    key,
    displayValue: values.size === 1 ? [...values][0]! : 'varies by target',
  }))
}
