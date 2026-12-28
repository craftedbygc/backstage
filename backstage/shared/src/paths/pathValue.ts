/**
 * The value of a `types.path()` prop: a line through points in space, when to
 * be where on it, and where to look on the way. Plain JSON, saved as one value.
 *
 * Only the shape of the value. The maths is in `createPathSampler.ts`, which
 * Backstage Lite leaves out.
 */
import type {KeyframeEase} from '@unseenco/backstage-shared/sequence/keyframeEaseType'

/** `[x, y, z]` */
export type Vec3 = [x: number, y: number, z: number]

/** A place the path goes through. */
export type PathPoint = {
  id: string
  pos: Vec3
  /**
   * The Bézier handles before and after the point, relative to it. Without them
   * the curve through the point is worked out from its neighbours.
   */
  in?: Vec3
  out?: Vec3
  /**
   * When to arrive, from 0 (the start of the clip) to 1 (its end). Without it,
   * the time follows from the distance. Unused on the first and last points.
   */
  at?: number
  /** How long to wait at the point, as a share of the clip. */
  hold?: number
}

/** What a look key looks at. */
export type PathLookTarget =
  /** The path itself, `distance` further along. */
  | {type: 'ahead'; distance?: number}
  /** A place in space. */
  | {type: 'point'; pos: Vec3}
  /** An object on the path's sheet, followed when it moves. */
  | {type: 'object'; key: string}
  /** A fixed direction, in radians. Yaw 0 looks along -z and turns left. */
  | {type: 'angle'; yaw: number; pitch: number; roll?: number}

/** From here on, look at `to`. Between two keys, the look turns from one to the other. */
export type PathLookKey = {
  id: string
  /** The id of the point it comes after, so that it moves along when that is retimed. */
  after: string
  /** How far it is between arriving at that point (0) and at the next one (1). */
  k: number
  to: PathLookTarget
  /** The easing of the turn to the next key: Bézier handles, a spring or a bounce, or `hold` for a cut. */
  ease?: PathLookEase
  /** Which way to turn to the next key. Without it, the shortest calm way. */
  turn?: 'left' | 'right'
}

export type PathLookEase =
  [x1: number, y1: number, x2: number, y2: number] | KeyframeEase | 'hold'

export type PathValue = {
  /** Tells it apart from a compound's value: a path is replaced whole, not merged. */
  type: 'path'
  /** Whether the last point connects to the first. */
  closed: boolean
  /** `points` uses the times of the points. `even` keeps one speed all the way. */
  timing: 'points' | 'even'
  /** How much of the clip it takes to get up to speed, and to slow down, from 0 to 1. */
  easeIn: number
  easeOut: number
  /** How far to lean into corners. 0 stays level. */
  lean: number
  points: PathPoint[]
  /** By time. Without any, it looks ahead. */
  look: PathLookKey[]
}

/**
 * What `types.path()` takes: a {@link PathValue} where everything but the
 * points can be left out. Points can be plain `[x, y, z]`.
 */
export type PathInput = {
  points: ReadonlyArray<
    Readonly<Vec3> | (Omit<PathPoint, 'id'> & {id?: string})
  >
  look?: ReadonlyArray<
    Omit<PathLookKey, 'id' | 'after' | 'k' | 'to'> & {
      id?: string
      /** The id of a point, or its index. */
      after?: string | number
      k?: number
      to: PathLookTarget | 'ahead' | Readonly<Vec3>
    }
  >
} & Partial<Omit<PathValue, 'type' | 'points' | 'look'>>

/** The most of a clip that one point can wait. */
const MAX_HOLD = 0.95

/** Whether a value is a path's. Compounds never hold arrays, so this can't be one. */
export const isPathValue = (value: unknown): value is PathValue =>
  typeof value === 'object' &&
  value !== null &&
  (value as PathValue).type === 'path' &&
  Array.isArray((value as PathValue).points)

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const toVec3 = (v: unknown): Vec3 | undefined =>
  Array.isArray(v) && v.length === 3 && v.every(isFiniteNumber)
    ? [v[0], v[1], v[2]]
    : undefined

const numberIn = (
  v: unknown,
  min: number,
  max: number,
  fallback: number,
): number => (isFiniteNumber(v) ? Math.min(max, Math.max(min, v)) : fallback)

/** An id that isn't taken yet. The same input always gives the same ids. */
function uniqueId(
  id: unknown,
  prefix: string,
  index: number,
  taken: Set<string>,
) {
  let result =
    typeof id === 'string' && id !== '' ? id : `${prefix}${index + 1}`
  if (taken.has(result)) {
    let n = index + 1
    while (taken.has(`${prefix}${n}`)) n++
    result = `${prefix}${n}`
  }
  taken.add(result)
  return result
}

function toPoint(
  json: unknown,
  index: number,
  taken: Set<string>,
): PathPoint | undefined {
  const pos = toVec3(isObject(json) ? json.pos : json)
  if (!pos) return undefined
  const source = isObject(json) ? json : {}
  const point: PathPoint = {
    id: uniqueId(source.id, 'p', index, taken),
    pos,
  }
  const before = toVec3(source.in)
  const after = toVec3(source.out)
  // One handle alone says how the other one should be
  if (before || after) {
    point.in = before ?? (after!.map((v) => -v) as Vec3)
    point.out = after ?? (before!.map((v) => -v) as Vec3)
  }
  if (isFiniteNumber(source.at)) point.at = numberIn(source.at, 0, 1, 0)
  if (isFiniteNumber(source.hold) && source.hold > 0) {
    point.hold = Math.min(source.hold, MAX_HOLD)
  }
  return point
}

function toTarget(json: unknown): PathLookTarget | undefined {
  if (json === 'ahead') return {type: 'ahead'}
  const place = toVec3(json)
  if (place) return {type: 'point', pos: place}
  if (!isObject(json)) return undefined
  switch (json.type) {
    case 'ahead':
      return isFiniteNumber(json.distance) && json.distance > 0
        ? {type: 'ahead', distance: json.distance}
        : {type: 'ahead'}
    case 'point': {
      const pos = toVec3(json.pos)
      return pos && {type: 'point', pos}
    }
    case 'object':
      return typeof json.key === 'string' && json.key !== ''
        ? {type: 'object', key: json.key}
        : undefined
    case 'angle': {
      if (!isFiniteNumber(json.yaw) || !isFiniteNumber(json.pitch)) {
        return undefined
      }
      const {yaw, pitch, roll} = json
      return {
        type: 'angle',
        yaw,
        pitch,
        ...(isFiniteNumber(roll) && roll !== 0 ? {roll} : {}),
      }
    }
    default:
      return undefined
  }
}

function toEase(json: unknown): PathLookEase | undefined {
  if (json === 'hold') return json
  if (Array.isArray(json)) {
    return json.length === 4 && json.every(isFiniteNumber)
      ? [json[0], json[1], json[2], json[3]]
      : undefined
  }
  if (!isObject(json)) return undefined
  if (json.type === 'spring' && isFiniteNumber(json.bounce)) {
    return {type: 'spring', bounce: json.bounce}
  }
  if (
    json.type === 'bounce' &&
    isFiniteNumber(json.count) &&
    isFiniteNumber(json.height)
  ) {
    return {type: 'bounce', count: json.count, height: json.height}
  }
  return undefined
}

function toLookKey(
  json: unknown,
  index: number,
  points: PathPoint[],
  taken: Set<string>,
): PathLookKey | undefined {
  if (!isObject(json)) return undefined
  const to = toTarget(json.to)
  const after =
    typeof json.after === 'number'
      ? points[json.after]?.id
      : (json.after ?? points[0].id)
  if (!to || typeof after !== 'string') return undefined
  const key: PathLookKey = {
    id: uniqueId(json.id, 'k', index, taken),
    after,
    k: numberIn(json.k, 0, 1, 0),
    to,
  }
  const ease = toEase(json.ease)
  if (ease) key.ease = ease
  if (json.turn === 'left' || json.turn === 'right') key.turn = json.turn
  return key
}

/**
 * A path from anything that looks like one, with every field filled in. Holds no
 * reference to `json`. `undefined` when it has fewer than two points.
 */
export function toPathValue(json: unknown): PathValue | undefined {
  if (!isObject(json) || !Array.isArray(json.points)) return undefined
  const pointIds = new Set<string>()
  const points = json.points.flatMap((p: unknown, i: number) => {
    const point = toPoint(p, i, pointIds)
    return point ? [point] : []
  })
  if (points.length < 2) return undefined

  const keyIds = new Set<string>()
  const look = (Array.isArray(json.look) ? json.look : []).flatMap(
    (k: unknown, i: number) => {
      const key = toLookKey(k, i, points, keyIds)
      return key ? [key] : []
    },
  )
  const order = new Map(points.map((p, i) => [p.id, i]))
  const placeOf = (key: PathLookKey) =>
    (order.get(key.after) ?? points.length) + key.k
  look.sort((a, b) => placeOf(a) - placeOf(b))

  return {
    type: 'path',
    closed: json.closed === true,
    timing: json.timing === 'even' ? 'even' : 'points',
    easeIn: numberIn(json.easeIn, 0, 1, 0.25),
    easeOut: numberIn(json.easeOut, 0, 1, 0.25),
    lean: numberIn(json.lean, -2, 2, 0),
    points,
    look,
  }
}
