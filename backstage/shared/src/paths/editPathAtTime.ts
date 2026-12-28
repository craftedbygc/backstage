/** Changing a path from what moves along it: where it is at a time, or looks. */
import {
  directionOf,
  placeInDirection,
} from '@unseenco/backstage-shared/paths/createPathLook'
import type {
  LookDirection,
  PositionOfObject,
} from '@unseenco/backstage-shared/paths/createPathLook'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  addLookKey,
  bendPath,
  listLookKeys,
  updateLookKey,
} from '@unseenco/backstage-shared/paths/editPath'
import type {
  PathLookTarget,
  PathValue,
  Vec3,
} from '@unseenco/backstage-shared/paths/pathValue'
import {
  add,
  clamp,
  distanceBetween,
  scaled,
  subtract,
} from '@unseenco/backstage-shared/paths/vec3'

const rounded = (v: number, digits = 3) => Number(v.toFixed(digits))

/** Bends the path so that it is at `to` at a time. */
export function movePathAt(path: PathValue, time: number, to: Vec3): PathValue {
  // A bend changes the length, and with it which place the time is at: this
  // looks for the place that is still at the time after it is bent
  const placeAt = (p: PathValue) => {
    const {curve, timing} = getPathSampler(p)
    const {segment, k} = curve.place(timing.distanceAt(time))
    return segment + k
  }
  const last = getPathSampler(path).curve.segments.length
  const bendAt = (place: number) => {
    const segment = Math.min(Math.floor(place), last - 1)
    return bendPath(path, {segment, k: place - segment}, to)
  }
  let place = placeAt(path)
  let best = {path, off: Infinity}
  let before: {place: number; error: number} | undefined
  for (let i = 0; i < 12; i++) {
    const bent = bendAt(place)
    const off = distanceBetween(getPathSampler(bent).positionAt(time), to)
    if (off < best.off) best = {path: bent, off}
    if (off < 1e-3) break
    const error = placeAt(bent) - place
    const slope = before && (error - before.error) / (place - before.place)
    before = {place, error}
    // Towards where a line through the last two would be right
    const step = slope && slope < -0.05 ? -error / slope : error * 0.6
    place = clamp(place + clamp(step, -0.3, 0.3), 0, last)
    if (place === before.place) break
  }
  return best.path
}

/** How far off a new point to look at goes: about the middle of the path. */
function usualDistance(path: PathValue, position: Vec3): number {
  const sum = path.points.reduce((s, p) => add(s, p.pos), [0, 0, 0] as Vec3)
  return Math.max(
    distanceBetween(position, scaled(sum, 1 / path.points.length)),
    getPathSampler(path).curve.length * 0.1,
    0.01,
  )
}

function pointInDirection(
  path: PathValue,
  time: number,
  direction: LookDirection,
  distance?: number,
): PathLookTarget {
  const position = getPathSampler(path).positionAt(time)
  const pos = placeInDirection(
    position,
    direction,
    distance ?? usualDistance(path, position),
  )
  return {type: 'point', pos: pos.map((v) => rounded(v)) as Vec3}
}

const angleOf = (direction: LookDirection, roll = 0): PathLookTarget => ({
  type: 'angle',
  yaw: rounded(direction.yaw, 4),
  pitch: rounded(direction.pitch, 4),
  ...(roll === 0 ? {} : {roll}),
})

/**
 * A target of another type that looks the same way at that time, so that
 * changing the type doesn't move the view.
 */
export function targetLikeNow(
  type: 'point' | 'angle',
  path: PathValue,
  time: number,
  positionOf: PositionOfObject,
): PathLookTarget {
  const direction = getPathSampler(path).lookAt(time, positionOf)
  return type === 'angle'
    ? angleOf(direction)
    : pointInDirection(path, time, direction)
}

/** A look key this close to a time is the one to change there. */
const SAME_TIME = 0.01

/**
 * Looks in a direction at a time. A look key that is there is changed,
 * otherwise there will be one.
 */
export function aimPathAt(
  path: PathValue,
  time: number,
  direction: LookDirection,
  positionOf: PositionOfObject,
): {path: PathValue; id: string} {
  const found = listLookKeys(path).find(
    (k) => Math.abs(k.time - time) <= SAME_TIME,
  )
  if (!found) {
    return addLookKey(path, time, pointInDirection(path, time, direction))
  }
  const {id, to} = found.key
  const position = getPathSampler(path).positionAt(found.time)
  const place =
    to.type === 'point'
      ? to.pos
      : to.type === 'object'
        ? positionOf(to.key)
        : undefined
  const isSomewhere = place && directionOf(subtract(place, position))
  return {
    id,
    path: updateLookKey(path, id, {
      to:
        to.type === 'angle'
          ? angleOf(direction, to.roll)
          : pointInDirection(
              path,
              found.time,
              direction,
              isSomewhere ? distanceBetween(place, position) : undefined,
            ),
    }),
  }
}
