/** When a path is where: its points' times and waits, and speeding up and down. */
import type {PathCurve} from './createPathCurve'
import type {PathValue} from './pathValue'
import {clamp} from './vec3'

/** All times go from 0 to 1 over the clip. */
export type PathTiming = {
  /**
   * When the path gets to each point, and when it leaves it again. A closed
   * path has one more at the end: its first point again.
   */
  stops: Array<{arrive: number; leave: number}>
  distanceAt(time: number): number
  /** The first time it is there. */
  timeAt(distance: number): number
  /** Distance per clip. */
  speedAt(time: number): number
}

/** The least time between two points. */
export const MIN_GAP = 0.002
/** The most of a clip that all waits together take. */
const MAX_TOTAL_HOLD = 0.95

/** Only keeps from dividing by 0. Eased, the last moments of a path are very short. */
const SHORTEST = 1e-15

type Ease = {
  apply(x: number): number
  slope(x: number): number
  invert(y: number): number
}

/** Goes from 0 to 1 at one speed, but starts and ends slowly. */
function createEaseInOut(easeIn: number, easeOut: number): Ease {
  const total = easeIn + easeOut
  const a = total > 1 ? easeIn / total : easeIn
  const b = total > 1 ? easeOut / total : easeOut
  const top = 1 / (1 - (a + b) / 2)
  /** The distance covered while the speed goes up from 0 to 1 as a smooth step. */
  const ramp = (x: number) => x * x * x * (1 - x / 2)
  const step = (x: number) => x * x * (3 - 2 * x)
  const apply = (x: number) =>
    x < a
      ? top * a * ramp(x / a)
      : x > 1 - b
        ? 1 - top * b * ramp((1 - x) / b)
        : top * (x - a / 2)
  const invertRamp = (y: number) => {
    let low = 0
    let high = 1
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2
      if (ramp(middle) < y) low = middle
      else high = middle
    }
    return (low + high) / 2
  }
  return {
    apply,
    slope: (x) =>
      x < a ? top * step(x / a) : x > 1 - b ? top * step((1 - x) / b) : top,
    invert: (y) =>
      y <= 0
        ? 0
        : y >= 1
          ? 1
          : y < (top * a) / 2
            ? a * invertRamp(y / (top * a))
            : y > 1 - (top * b) / 2
              ? 1 - b * invertRamp((1 - y) / (top * b))
              : y / top + a / 2,
  }
}

/** The harmonic mean: near the lower of the two, so the curve never overshoots. */
const softer = (a: number, b: number) => (a + b > 0 ? (2 * a * b) / (a + b) : 0)

export function createPathTiming(
  path: Pick<PathValue, 'points' | 'timing' | 'easeIn' | 'easeOut'>,
  curve: PathCurve,
): PathTiming {
  const {distances, length} = curve
  const last = distances.length - 1
  const ownTimes = path.timing === 'points'
  const pointOf = (stop: number) =>
    // The first point's wait is at the start only
    ownTimes ? path.points[stop] : undefined

  const holds = distances.map((_, i) => pointOf(i)?.hold ?? 0)
  const wanted = holds.reduce((sum, h) => sum + h, 0)
  const holdScale = wanted > MAX_TOTAL_HOLD ? MAX_TOTAL_HOLD / wanted : 1
  const waited = [0]
  holds.forEach((h, i) => {
    holds[i] = h * holdScale
    waited.push(waited[i] + holds[i])
  })
  /** How much of the clip it moves. The waits are cut out for the rest of the maths. */
  const moving = 1 - waited[waited.length - 1]

  const ease = createEaseInOut(path.easeIn, path.easeOut)

  // In moving time, before easing: times that are set, kept in order
  const times: Array<number | undefined> = distances.map((_, i) => {
    if (i === 0) return 0
    if (i === last) return 1
    const at = pointOf(i)?.at
    return at === undefined ? undefined : clamp((at - waited[i]) / moving, 0, 1)
  })
  let earliest = 0
  for (let i = 1; i < last; i++) {
    earliest += MIN_GAP
    const time = times[i]
    if (time === undefined) continue
    times[i] = earliest = clamp(time, earliest, 1 - (last - i) * MIN_GAP)
  }

  // Eased. The points in between set times are spread by distance
  const eased = times.map((t) => (t === undefined ? t : ease.apply(t)))
  let from = 0
  for (let i = 1; i <= last; i++) {
    if (eased[i] === undefined) continue
    const start = eased[from]!
    const span = eased[i]! - start
    const covered = distances[i] - distances[from]
    for (let j = from + 1; j < i; j++) {
      eased[j] =
        start +
        span *
          (covered > 0
            ? (distances[j] - distances[from]) / covered
            : (j - from) / (i - from))
    }
    from = i
  }
  const knots = eased as number[]

  const speeds = knots.slice(1).map((t, i) => {
    return (distances[i + 1] - distances[i]) / Math.max(SHORTEST, t - knots[i])
  })
  const speedAtStop = knots.map((_, i) => {
    const isEnd = i === 0 || i === last
    if (!isEnd) {
      return holds[i] > 0 ? 0 : softer(speeds[i - 1], speeds[i])
    }
    return curve.isClosed && holds[0] === 0
      ? softer(speeds[0], speeds[last - 1])
      : speeds[i === 0 ? 0 : last - 1]
  })

  const stops = knots.map((t, i) => {
    const arrive =
      i === 0
        ? 0
        : (i === last ? 1 : (times[i] ?? ease.invert(t))) * moving + waited[i]
    return {arrive, leave: arrive + holds[i]}
  })

  /** Where in moving time a time is, before easing, and between which stops. */
  function locate(time: number) {
    const t = clamp(time, 0, 1)
    let i = 0
    while (i < last - 1 && t >= stops[i + 1].arrive) i++
    const isWaiting =
      t < stops[i].leave || (i === last - 1 && t > stops[last].arrive)
    const stop = t < stops[i].leave ? i : last
    return {i, isWaiting, stop, x: clamp((t - waited[i + 1]) / moving, 0, 1)}
  }

  function onSpan(i: number, w: number) {
    const gap = Math.max(SHORTEST, knots[i + 1] - knots[i])
    const x = clamp((w - knots[i]) / gap, 0, 1)
    return {gap, x, x2: x * x, x3: x * x * x}
  }

  function distanceAt(time: number): number {
    const {i, isWaiting, stop, x: moved} = locate(time)
    if (isWaiting) return distances[stop]
    const {gap, x, x2, x3} = onSpan(i, ease.apply(moved))
    return (
      (2 * x3 - 3 * x2 + 1) * distances[i] +
      (x3 - 2 * x2 + x) * gap * speedAtStop[i] +
      (3 * x2 - 2 * x3) * distances[i + 1] +
      (x3 - x2) * gap * speedAtStop[i + 1]
    )
  }

  return {
    stops,
    distanceAt,
    timeAt(distance) {
      const d = clamp(distance, 0, length)
      let low = 0
      let high = 1
      for (let i = 0; i < 40; i++) {
        const middle = (low + high) / 2
        if (distanceAt(middle) < d) low = middle
        else high = middle
      }
      return (low + high) / 2
    },
    speedAt(time) {
      const {i, isWaiting, x: moved} = locate(time)
      if (isWaiting) return 0
      const {gap, x, x2} = onSpan(i, ease.apply(moved))
      const slope =
        ((6 * x2 - 6 * x) * (distances[i] - distances[i + 1])) / gap +
        (3 * x2 - 4 * x + 1) * speedAtStop[i] +
        (3 * x2 - 2 * x) * speedAtStop[i + 1]
      return Math.max(0, (slope * ease.slope(moved)) / moving)
    },
  }
}
