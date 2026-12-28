/** Where a path looks, and how it turns from one thing to the next. */
import UnitBezier from 'timing-function/lib/UnitBezier'
import {createEase} from '@unseenco/backstage-shared/sequence/keyframeEase'
import type {PathCurve} from './createPathCurve'
import type {PathTiming} from './createPathTiming'
import type {
  PathLookEase,
  PathLookKey,
  PathLookTarget,
  PathValue,
  Vec3,
} from './pathValue'
import {add, clamp, distanceBetween, lengthOf, scaled, subtract} from './vec3'

/**
 * A direction as two angles in radians. Yaw 0 looks along -z, as cameras do, and
 * turns left. Pitch goes up.
 */
export type LookDirection = {yaw: number; pitch: number; roll: number}

/** Where an object is. `undefined` when it isn't on the page or has no position. */
export type PositionOfObject = (objectKey: string) => Vec3 | undefined

/** How far ahead to look by default, as a share of the path. */
const DEFAULT_AHEAD = 0.05
/** Straight up and down have no yaw, so stay just short of them. */
const MAX_PITCH = (89.5 * Math.PI) / 180
const TURN = 2 * Math.PI
/** How finely a turn is followed to choose its side. */
const STEPS = 48

const ahead: PathLookTarget = {type: 'ahead'}

export const aheadDistance = (
  target: Extract<PathLookTarget, {type: 'ahead'}>,
  curve: PathCurve,
): number => target.distance ?? curve.length * DEFAULT_AHEAD

/** When a look key is. `undefined` when the point it comes after is gone. */
export function timeOfLookKey(
  {after, k}: Pick<PathLookKey, 'after' | 'k'>,
  points: PathValue['points'],
  {stops}: PathTiming,
): number | undefined {
  const i = points.findIndex((p) => p.id === after)
  if (i < 0) return undefined
  const from = stops[i].arrive
  const to = stops[i + 1]?.arrive ?? 1
  return from + k * (to - from)
}

/**
 * When a closed path turns from its last look key back to its first: on the way
 * back to its first point, so that closing a path doesn't change the look before
 * that. `undefined` when there is nothing to turn back to.
 */
export function turnBackTime(
  path: Pick<PathValue, 'points' | 'look'>,
  curve: PathCurve,
  timing: PathTiming,
): number | undefined {
  const times = path.look.flatMap(
    (key) => timeOfLookKey(key, path.points, timing) ?? [],
  )
  return curve.isClosed && times.length > 1
    ? Math.max(timing.stops[path.points.length - 1].leave, ...times)
    : undefined
}

export function directionOf(vector: Vec3): LookDirection | undefined {
  const size = lengthOf(vector)
  if (size < 1e-6) return undefined
  const [x, y, z] = vector
  return {
    yaw: Math.atan2(-x, -z),
    pitch: clamp(Math.asin(clamp(y / size, -1, 1)), -MAX_PITCH, MAX_PITCH),
    roll: 0,
  }
}

export function vectorOf({yaw, pitch}: LookDirection): Vec3 {
  const flat = Math.cos(pitch)
  return [-Math.sin(yaw) * flat, Math.sin(pitch), -Math.cos(yaw) * flat]
}

/** The same angle, within half a turn of `near`. */
const closestTo = (angle: number, near: number) =>
  angle - TURN * Math.round((angle - near) / TURN)

/** Slow at both ends, and without a jump in how fast it speeds up. */
const calm = (x: number) => x * x * x * (x * (6 * x - 15) + 10)

export function createLookEase(ease: PathLookEase | undefined) {
  if (!ease) return calm
  if (ease === 'hold') return (x: number) => (x < 1 ? 0 : 1)
  if (!Array.isArray(ease)) return createEase(ease)
  const solver = new UnitBezier(...ease)
  return (x: number) => solver.solveSimple(x)
}

/** The way from one key to the next, or on from the last one. */
type Span = {
  /** The end is after 1 in a closed path, where the last key turns to the first. */
  start: number
  end: number
  from: PathLookTarget
  to: PathLookTarget
  ease: (x: number) => number
  turn: PathLookKey['turn']
  /** The keys of the objects either end looks at. */
  objects: string[]
  /** How far the yaw is to go, along the span. Worked out when it is first needed. */
  yaws?: Float64Array
  /** Where the objects were then. */
  places?: Array<Vec3 | undefined>
}

const isSameTarget = (a: PathLookTarget, b: PathLookTarget) =>
  a === b || JSON.stringify(a) === JSON.stringify(b)

export type PathLook = {
  directionAt(time: number, positionOf: PositionOfObject): LookDirection
}

export function createPathLook(
  path: Pick<PathValue, 'points' | 'look'>,
  curve: PathCurve,
  timing: PathTiming,
): PathLook {
  const keys = path.look
    .flatMap((key) => {
      const time = timeOfLookKey(key, path.points, timing)
      return time === undefined ? [] : [{key, time}]
    })
    .sort((a, b) => a.time - b.time)

  const turnsBackAt = turnBackTime(path, curve, timing)
  const spans = keys.flatMap(({key, time}, i): Span[] => {
    const isLast = i === keys.length - 1
    if (isLast && turnsBackAt === undefined) return []
    const next = keys[isLast ? 0 : i + 1]
    return [
      {
        start: isLast ? turnsBackAt! : time,
        end: isLast ? next.time + 1 : next.time,
        from: key.to,
        to: next.key.to,
        ease: createLookEase(key.ease),
        turn: key.turn,
        objects: [key.to, next.key.to].flatMap((t) =>
          t.type === 'object' ? [t.key] : [],
        ),
      },
    ]
  })

  function directionTo(
    target: PathLookTarget,
    time: number,
    positionOf: PositionOfObject,
  ): LookDirection {
    if (target.type === 'angle') {
      const {yaw, pitch, roll = 0} = target
      return {yaw, pitch: clamp(pitch, -MAX_PITCH, MAX_PITCH), roll}
    }
    const distance = timing.distanceAt(time)
    const position = curve.positionAt(distance)
    const place =
      target.type === 'point'
        ? target.pos
        : target.type === 'object'
          ? positionOf(target.key)
          : curve.positionAt(distance + aheadDistance(target, curve))
    return (
      (place && directionOf(subtract(place, position))) ??
      // The target is gone, or right where the camera is
      directionOf(curve.directionAt(distance))!
    )
  }

  /** Chooses the side to turn, by which one never has to turn fast. */
  function planTurn(span: Span, positionOf: PositionOfObject) {
    const {start, end, from, to, ease, turn} = span
    const fromYaws = new Float64Array(STEPS + 1)
    const differences = new Float64Array(STEPS + 1)
    for (let i = 0; i <= STEPS; i++) {
      const time = wrapTime(start + ((end - start) * i) / STEPS)
      const a = directionTo(from, time, positionOf).yaw
      const b = directionTo(to, time, positionOf).yaw
      fromYaws[i] = closestTo(a, i ? fromYaws[i - 1] : a)
      differences[i] = closestTo(b - a, i ? differences[i - 1] : 0)
    }
    const fastest = (turns: number) => {
      let max = 0
      let last = fromYaws[0]
      for (let i = 1; i <= STEPS; i++) {
        const yaw =
          fromYaws[i] + ease(i / STEPS) * (differences[i] + turns * TURN)
        max = Math.max(max, Math.abs(yaw - last))
        last = yaw
      }
      return max
    }
    const isLeft = differences[0] > 0
    const turns = isSameTarget(from, to)
      ? 0
      : turn
        ? turn === 'left'
          ? Number(!isLeft)
          : -Number(isLeft)
        : [0, -1, 1].reduce((best, n) =>
            fastest(n) < fastest(best) - 1e-9 ? n : best,
          )
    span.yaws = differences.map((d) => d + turns * TURN)
    span.places = span.objects.map(positionOf)
  }

  let lastSpan: Span | undefined
  let lastYaw = 0

  /** How far the yaw is to go in a span, `x` along it. */
  function yawToGo(
    span: Span,
    x: number,
    difference: number,
    positionOf: PositionOfObject,
  ) {
    const isAsPlanned =
      span.places &&
      span.objects.every((key, i) => {
        const before = span.places![i]
        const now = positionOf(key)
        return before && now
          ? distanceBetween(before, now) < 1e-6
          : before === now
      })
    // An object that moves while the camera turns must not change its side
    if (!isAsPlanned && lastSpan === span) return closestTo(difference, lastYaw)
    if (!isAsPlanned) planTurn(span, positionOf)
    const step = clamp(x, 0, 1) * STEPS
    const i = Math.min(STEPS - 1, Math.floor(step))
    const planned =
      span.yaws![i] + (span.yaws![i + 1] - span.yaws![i]) * (step - i)
    return closestTo(difference, planned)
  }

  const wrapTime = (time: number) => (time > 1 ? time - 1 : time)

  return {
    directionAt(time, positionOf) {
      if (spans.length === 0) {
        return directionTo(keys[0]?.key.to ?? ahead, time, positionOf)
      }
      const isIn = ({start, end}: Span, t: number) => t >= start && t < end
      const span =
        spans.find((s) => isIn(s, time)) ??
        (curve.isClosed ? spans.find((s) => isIn(s, time + 1)) : undefined)
      if (!span) {
        // At its very end, a closed path is back at its first key
        const isFirst =
          time < spans[0].start ||
          (turnsBackAt !== undefined && time >= spans[spans.length - 1].end)
        return directionTo(
          keys[isFirst ? 0 : keys.length - 1].key.to,
          time,
          positionOf,
        )
      }
      const local = time >= span.start ? time : time + 1
      const x = (local - span.start) / (span.end - span.start)
      const a = directionTo(span.from, time, positionOf)
      const b = directionTo(span.to, time, positionOf)
      const toGo = yawToGo(span, x, b.yaw - a.yaw, positionOf)
      lastSpan = span
      lastYaw = toGo
      const e = span.ease(x)
      return {
        yaw: a.yaw + e * toGo,
        pitch: clamp(a.pitch + e * (b.pitch - a.pitch), -MAX_PITCH, MAX_PITCH),
        roll: a.roll + e * (b.roll - a.roll),
      }
    },
  }
}

/** A place that far in front of `position`. */
export const placeInDirection = (
  position: Vec3,
  direction: LookDirection,
  distance: number,
): Vec3 => add(position, scaled(vectorOf(direction), distance))
