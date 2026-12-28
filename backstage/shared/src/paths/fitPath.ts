/** Turns a recorded move, one position per frame, into a path with few points. */
import {createPathCurve} from './createPathCurve'
import {createPathTiming} from './createPathTiming'
import {directionOf} from './createPathLook'
import {getPathSampler} from './createPathSampler'
import {toPathValue} from './pathValue'
import type {PathLookKey, PathPoint, PathValue, Vec3} from './pathValue'
import {add, distanceBetween, dot, scaled, subtract} from './vec3'

export type RecordedMove = {
  /** In seconds or any other unit, going up. */
  times: ReadonlyArray<number>
  positions: ReadonlyArray<Vec3>
  /** Which way it looks in each frame. */
  directions?: ReadonlyArray<Vec3>
  /** How far it is rolled to the left in each frame, in radians. */
  rolls?: ReadonlyArray<number>
}

const MAX_POINTS = 20
/** How far off the path can be, as a share of its length. */
const SHAPE_TOLERANCE = 0.004
/** How far off it can be at any one time. */
const TIME_TOLERANCE = 0.012
/** In radians: half a degree. */
const LOOK_TOLERANCE = 0.0087
const MAX_LOOK_KEYS = 32

const rounded = (v: number) => Math.round(v * 1e4) / 1e4
const roundedVec = (v: Vec3): Vec3 => [
  rounded(v[0]),
  rounded(v[1]),
  rounded(v[2]),
]

/**
 * Adds a point where the path is furthest off, until it is close enough. Gives
 * the same path for the same move every time.
 */
export function fitPath(move: RecordedMove): PathValue | undefined {
  const {positions} = move
  const count = positions.length
  if (count < 2) return undefined
  const start = move.times[0]
  const duration = move.times[count - 1] - start || 1
  const times = move.times.map((t) => (t - start) / duration)
  let length = 0
  for (let i = 1; i < count; i++) {
    length += distanceBetween(positions[i], positions[i - 1])
  }
  if (length < 1e-6) return undefined

  const closed =
    distanceBetween(positions[0], positions[count - 1]) < length * 1e-4
  const frames = [0, count - 1]
  // A loop needs some shape before it can be measured
  if (closed) frames.push(Math.round(count / 3), Math.round((2 * count) / 3))
  frames.sort((a, b) => a - b)

  const pointsOf = (): PathPoint[] =>
    (closed ? frames.slice(0, -1) : frames).map((frame, i) => ({
      id: `p${i + 1}`,
      pos: roundedVec(positions[frame]),
      ...(i > 0 && i < frames.length - 1 ? {at: rounded(times[frame])} : {}),
    }))

  let best = fitEase(pointsOf(), closed, times, positions)
  while (frames.length < Math.min(MAX_POINTS, count)) {
    const {curve, distanceAt} = best
    let worst = 1
    let worstFrame = -1
    for (let i = 1; i < count - 1; i++) {
      if (frames.includes(i)) continue
      const expected = distanceAt(times[i])
      const inTime =
        distanceBetween(curve.positionAt(expected), positions[i]) / length
      const off = Math.max(
        distanceToCurve(positions[i], curve, expected) /
          length /
          SHAPE_TOLERANCE,
        inTime / TIME_TOLERANCE,
      )
      if (off > worst) {
        worst = off
        worstFrame = i
      }
    }
    if (worstFrame < 0) break
    frames.push(worstFrame)
    frames.sort((a, b) => a - b)
    best = fitEase(pointsOf(), closed, times, positions)
  }

  const path = toPathValue({
    closed,
    easeIn: best.easeIn,
    easeOut: best.easeOut,
    points: pointsOf(),
  })!
  return {...path, look: fitLook(path, move, times)}
}

/** Finds how slowly the move starts and ends. */
function fitEase(
  points: PathPoint[],
  closed: boolean,
  times: number[],
  positions: ReadonlyArray<Vec3>,
) {
  const curve = createPathCurve(points, closed)
  const step = Math.max(1, Math.floor(times.length / 60))
  const attempt = (easeIn: number, easeOut: number) => {
    const {distanceAt} = createPathTiming(
      {points, timing: 'points', easeIn, easeOut},
      curve,
    )
    let error = 0
    for (let i = 0; i < times.length; i += step) {
      const off = distanceBetween(
        curve.positionAt(distanceAt(times[i])),
        positions[i],
      )
      error += off * off
    }
    return {curve, distanceAt, easeIn, easeOut, error}
  }
  let best = attempt(0, 0)
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i <= 10; i++) {
      const value = i / 20
      for (const next of [
        attempt(value, best.easeOut),
        attempt(best.easeIn, value),
      ]) {
        if (next.error < best.error * 0.999) best = next
      }
    }
  }
  return best
}

/** Near `expected`, where the curve should be at the time. */
function distanceToCurve(
  position: Vec3,
  curve: ReturnType<typeof createPathCurve>,
  expected: number,
): number {
  let center = expected
  let reach = curve.length * 0.1
  let closest = distanceBetween(curve.positionAt(center), position)
  for (let round = 0; round < 5; round++) {
    const from = center
    for (let i = -5; i <= 5; i++) {
      const at = from + (reach * i) / 5
      const d = distanceBetween(curve.positionAt(at), position)
      if (d < closest) {
        closest = d
        center = at
      }
    }
    reach /= 4
  }
  return closest
}

const angleBetween = (a: Vec3, b: Vec3) =>
  Math.acos(Math.min(1, Math.max(-1, dot(a, b))))

function fitLook(
  path: PathValue,
  {positions, directions, rolls}: RecordedMove,
  times: number[],
): PathLookKey[] {
  if (!directions) return []
  const first = path.points[0].id

  // Always the same place?
  const place = closestPlaceTo(positions, directions)
  const reach = getPathSampler(path).curve.length * SHAPE_TOLERANCE
  const isAtPlace =
    place &&
    directions.every((d, i) => {
      const to = directionTo(place, positions[i])
      if (!to) return true
      const angle = angleBetween(to, d)
      // Close by, a file's rounded frames make for a big angle
      const miss = angle * distanceBetween(place, positions[i])
      return angle < LOOK_TOLERANCE * 2 || (angle < 0.2 && miss < reach)
    })
  // Straight up or down, any small turn is a big roll
  const isRolled = rolls?.some(
    (roll, i) =>
      Math.abs(roll) * Math.hypot(directions[i][0], directions[i][2]) >
      LOOK_TOLERANCE,
  )
  if (isAtPlace && !isRolled) {
    return [
      {
        id: 'k1',
        after: first,
        k: 0,
        to: {type: 'point', pos: roundedVec(place)},
      },
    ]
  }

  // The angles in each frame, without jumps from one side to the other
  const angles = directions.map((d) => directionOf(d)!)
  for (let i = 1; i < angles.length; i++) {
    const turns = Math.round(
      (angles[i].yaw - angles[i - 1].yaw) / (2 * Math.PI),
    )
    angles[i] = {...angles[i], yaw: angles[i].yaw - turns * 2 * Math.PI}
  }
  const rows = angles.map(({yaw, pitch}, i) => [yaw, pitch, rolls?.[i] ?? 0])
  const frames = [0, rows.length - 1]
  while (frames.length < MAX_LOOK_KEYS) {
    let worst = LOOK_TOLERANCE
    let worstFrame = -1
    for (let f = 1; f < frames.length; f++) {
      const [a, b] = [frames[f - 1], frames[f]]
      for (let i = a + 1; i < b; i++) {
        const k = (times[i] - times[a]) / (times[b] - times[a])
        const off = Math.max(
          ...rows[i].map((v, c) =>
            Math.abs(v - (rows[a][c] + k * (rows[b][c] - rows[a][c]))),
          ),
        )
        if (off > worst) {
          worst = off
          worstFrame = i
        }
      }
    }
    if (worstFrame < 0) break
    frames.push(worstFrame)
    frames.sort((a, b) => a - b)
  }

  const {stops} = getPathSampler(path).timing
  const angleKeys = frames.map((frame, i): PathLookKey => {
    const [yaw, pitch, roll] = rows[frame]
    let at = 0
    while (
      at < path.points.length - 1 &&
      times[frame] >= stops[at + 1].arrive - 1e-6
    ) {
      at++
    }
    const from = stops[at].arrive
    const to = stops[at + 1]?.arrive ?? 1
    return {
      id: `k${i + 1}`,
      after: path.points[at].id,
      k:
        to > from
          ? rounded(Math.min(1, (times[frame] - from) / (to - from)))
          : 0,
      to: {
        type: 'angle',
        yaw: rounded(yaw),
        pitch: rounded(pitch),
        ...(Math.abs(roll) > 1e-3 ? {roll: rounded(roll)} : {}),
      },
      ease: [0, 0, 1, 1],
    }
  })
  // It never turned
  return frames.length === 2 &&
    rows[0].every((v, c) => Math.abs(v - rows[rows.length - 1][c]) < 1e-3)
    ? [angleKeys[0]]
    : angleKeys
}

const directionTo = (place: Vec3, from: Vec3): Vec3 | undefined => {
  const vector = subtract(place, from)
  const size = Math.sqrt(dot(vector, vector))
  return size > 1e-6 ? scaled(vector, 1 / size) : undefined
}

/** The place that lines from the positions in the directions come closest to. */
function closestPlaceTo(
  positions: ReadonlyArray<Vec3>,
  directions: ReadonlyArray<Vec3>,
): Vec3 | undefined {
  // Least squares: the sum of (I - d dᵀ) x = the sum of (I - d dᵀ) p
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  let right: Vec3 = [0, 0, 0]
  positions.forEach((p, i) => {
    const d = directions[i]
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        m[r * 3 + c] += (r === c ? 1 : 0) - d[r] * d[c]
      }
    }
    right = add(right, add(p, d, -dot(p, d)))
  })
  const [a, b, c, d, e, f, g, h, i] = m
  const cofactors = [e * i - f * h, f * g - d * i, d * h - e * g]
  const determinant = a * cofactors[0] + b * cofactors[1] + c * cofactors[2]
  const size = positions.length
  // Lines that are nearly parallel meet nowhere in particular
  if (Math.abs(determinant) < 1e-6 * size * size * size) return undefined
  const [x, y, z] = right
  return [
    (x * cofactors[0] + y * (c * h - b * i) + z * (b * f - c * e)) /
      determinant,
    (x * cofactors[1] + y * (a * i - c * g) + z * (c * d - a * f)) /
      determinant,
    (x * cofactors[2] + y * (b * g - a * h) + z * (a * e - b * d)) /
      determinant,
  ]
}
