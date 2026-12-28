/** The line of a path: Bézier segments, and where on them a distance is. */
import type {PathPoint, Vec3} from './pathValue'
import {add, clamp, lengthOf, scaled, subtract} from './vec3'

export type BezierSegment = [
  start: Vec3,
  handle1: Vec3,
  handle2: Vec3,
  end: Vec3,
]

/** A place on the curve: a segment, and how far along it is in the Bézier's own terms (0 to 1). */
export type PlaceOnCurve = {segment: number; k: number}

export type PathCurve = {
  isClosed: boolean
  segments: BezierSegment[]
  /** How long the whole path is. Never 0. */
  length: number
  /** How far along each segment starts, and at the end the length. */
  distances: number[]
  /** The position at a distance. An open path goes straight on past its ends. */
  positionAt(distance: number): Vec3
  /** The way the path goes there, of length 1. */
  directionAt(distance: number): Vec3
  place(distance: number): PlaceOnCurve
  distanceOf(place: PlaceOnCurve): number
}

/** Steps of the distance table in each segment. */
const STEPS = 96
/** Rounds of the slope solver. The error shrinks by more than half in each. */
const ROUNDS = 40
const TINY = 1e-6

export const bezierPoint = ([a, b, c, d]: BezierSegment, k: number): Vec3 => {
  const q = 1 - k
  const wa = q * q * q
  const wb = 3 * q * q * k
  const wc = 3 * q * k * k
  const wd = k * k * k
  return [
    wa * a[0] + wb * b[0] + wc * c[0] + wd * d[0],
    wa * a[1] + wb * b[1] + wc * c[1] + wd * d[1],
    wa * a[2] + wb * b[2] + wc * c[2] + wd * d[2],
  ]
}

const bezierDerivative = ([a, b, c, d]: BezierSegment, k: number): Vec3 => {
  const q = 1 - k
  const wa = 3 * q * q
  const wb = 6 * q * k
  const wc = 3 * k * k
  return [
    wa * (b[0] - a[0]) + wb * (c[0] - b[0]) + wc * (d[0] - c[0]),
    wa * (b[1] - a[1]) + wb * (c[1] - b[1]) + wc * (d[1] - c[1]),
    wa * (b[2] - a[2]) + wb * (c[2] - b[2]) + wc * (d[2] - c[2]),
  ]
}

/**
 * Slopes that make the curve bend evenly through the points (its curvature
 * doesn't jump), except where a point's own handles say otherwise.
 */
function solveSlopes(
  points: ReadonlyArray<PathPoint>,
  spans: number[],
  isClosed: boolean,
): Array<{in: Vec3; out: Vec3}> {
  const n = points.length
  const before = (i: number) => (i + n - 1) % n
  const slopes = points.map((p, i): {in: Vec3; out: Vec3} =>
    p.in && p.out
      ? {
          // The first and last points of an open path have a segment on one side only
          in: scaled(p.in, -3 / (spans[before(i)] ?? 1)),
          out: scaled(p.out, 3 / (spans[i] ?? 1)),
        }
      : {in: [0, 0, 0], out: [0, 0, 0]},
  )
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < n; i++) {
      if (points[i].in && points[i].out) continue
      let sum: Vec3 = [0, 0, 0]
      let weight = 0
      if (isClosed || i > 0) {
        const j = before(i)
        const k = 1 / spans[j]
        const chord = subtract(points[i].pos, points[j].pos)
        sum = add(sum, subtract(scaled(chord, 3 * k), slopes[j].out), k)
        weight += 2 * k
      }
      if (isClosed || i < n - 1) {
        const j = (i + 1) % n
        const k = 1 / spans[i]
        const chord = subtract(points[j].pos, points[i].pos)
        sum = add(sum, subtract(scaled(chord, 3 * k), slopes[j].in), k)
        weight += 2 * k
      }
      const slope = scaled(sum, 1 / weight)
      slopes[i] = {in: slope, out: slope}
    }
  }
  return slopes
}

export function createPathCurve(
  points: ReadonlyArray<PathPoint>,
  closed: boolean,
): PathCurve {
  // Two points can't enclose anything
  const isClosed = closed && points.length > 2
  const count = isClosed ? points.length : points.length - 1
  const next = (i: number) => points[(i + 1) % points.length]

  // Square roots of the distances keep the curve from overshooting between
  // points that are far apart and ones that are close together
  const spans = Array.from({length: count}, (_, i) =>
    Math.max(1e-3, Math.sqrt(lengthOf(subtract(next(i).pos, points[i].pos)))),
  )
  const slopes = solveSlopes(points, spans, isClosed)
  const segments = spans.map((span, i): BezierSegment => {
    const a = points[i].pos
    const b = next(i).pos
    return [
      a,
      add(a, slopes[i].out, span / 3),
      add(b, slopes[(i + 1) % points.length].in, -span / 3),
      b,
    ]
  })

  const table = new Float64Array(count * STEPS + 1)
  for (let i = 0; i < count; i++) {
    let speed = lengthOf(bezierDerivative(segments[i], 0))
    for (let j = 0; j < STEPS; j++) {
      const middle = lengthOf(bezierDerivative(segments[i], (j + 0.5) / STEPS))
      const end = lengthOf(bezierDerivative(segments[i], (j + 1) / STEPS))
      const at = i * STEPS + j
      table[at + 1] = table[at] + (speed + 4 * middle + end) / 6 / STEPS
      speed = end
    }
  }
  const length = Math.max(table[table.length - 1], TINY)
  const distances = Array.from({length: count + 1}, (_, i) => table[i * STEPS])

  const wrap = (distance: number) =>
    isClosed
      ? ((distance % length) + length) % length
      : clamp(distance, 0, length)

  function place(distance: number): PlaceOnCurve {
    const d = wrap(distance)
    let low = 0
    let high = table.length - 1
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (table[middle] <= d) low = middle
      else high = middle
    }
    const segment = Math.floor(low / STEPS)
    const k = (low % STEPS) / STEPS
    const f = (d - table[low]) / (table[high] - table[low] || 1)
    // The speed changes a little within a step too
    const v0 = lengthOf(bezierDerivative(segments[segment], k))
    const v1 = lengthOf(bezierDerivative(segments[segment], k + 1 / STEPS))
    const v = v0 + ((v1 - v0) * f) / 2
    const inStep = v > TINY ? (f * (v0 + v1)) / 2 / v : f
    return {segment, k: k + clamp(inStep, 0, 1) / STEPS}
  }

  function directionAt(distance: number): Vec3 {
    const {segment, k} = place(distance)
    let direction = bezierDerivative(segments[segment], k)
    if (lengthOf(direction) < TINY) {
      // A handle of no length: go by the points right next to it
      direction = subtract(
        bezierPoint(segments[segment], Math.min(1, k + 0.01)),
        bezierPoint(segments[segment], Math.max(0, k - 0.01)),
      )
    }
    const size = lengthOf(direction)
    return size > 0 ? scaled(direction, 1 / size) : [0, 0, -1]
  }

  function positionAt(distance: number): Vec3 {
    if (!isClosed && (distance < 0 || distance > length)) {
      const end = distance < 0 ? 0 : length
      return add(positionAt(end), directionAt(end), distance - end)
    }
    const {segment, k} = place(distance)
    return bezierPoint(segments[segment], k)
  }

  return {
    isClosed,
    segments,
    length,
    distances,
    positionAt,
    directionAt,
    place,
    distanceOf({segment, k}) {
      const step = (segment + k) * STEPS
      const low = Math.min(table.length - 2, Math.floor(step))
      return table[low] + (table[low + 1] - table[low]) * (step - low)
    },
  }
}
