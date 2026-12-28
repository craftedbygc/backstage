/** Where a path's camera is and how it is turned, at any time. */
import {createPathCurve} from './createPathCurve'
import type {PathCurve} from './createPathCurve'
import {createPathLook, vectorOf} from './createPathLook'
import type {LookDirection, PositionOfObject} from './createPathLook'
import {createPathTiming} from './createPathTiming'
import type {PathTiming} from './createPathTiming'
import type {PathValue, Vec3} from './pathValue'
import {clamp, dot} from './vec3'

export type PathSampler = {
  curve: PathCurve
  timing: PathTiming
  positionAt(time: number): Vec3
  /** With the lean in its roll. */
  lookAt(time: number, positionOf?: PositionOfObject): LookDirection
}

/** How much of the path a corner is measured over, to either side. */
const CORNER_REACH = 0.05
/** The roll in radians of the sharpest corner, at a lean of 1. */
const MAX_LEAN = 0.7

const nowhere: PositionOfObject = () => undefined

function buildSampler(path: PathValue): PathSampler {
  const curve = createPathCurve(path.points, path.closed)
  const timing = createPathTiming(path, curve)
  const look = createPathLook(path, curve, timing)

  /** To the left is positive, as is rolling to the left. */
  function leanAt(time: number, direction: LookDirection): number {
    if (path.lean === 0) return 0
    const distance = timing.distanceAt(time)
    const reach = curve.length * CORNER_REACH
    const a = curve.directionAt(distance - reach)
    const b = curve.directionAt(distance + reach)
    const corner = clamp(
      Math.atan2(a[2] * b[0] - a[0] * b[2], a[0] * b[0] + a[2] * b[2] + 0.05),
      -1,
      1,
    )
    // Standing still there is nothing to lean into
    const pace = clamp(timing.speedAt(time) / curve.length, 0, 1)
    // Looking back, the same lean is the other way around
    const forwards = dot(vectorOf(direction), curve.directionAt(distance))
    return (
      corner * path.lean * MAX_LEAN * pace * pace * (3 - 2 * pace) * forwards
    )
  }

  return {
    curve,
    timing,
    positionAt: (time) => curve.positionAt(timing.distanceAt(time)),
    lookAt(time, positionOf = nowhere) {
      const t = clamp(time, 0, 1)
      const direction = look.directionAt(t, positionOf)
      return {...direction, roll: direction.roll + leanAt(t, direction)}
    },
  }
}

const samplers = new WeakMap<PathValue, PathSampler>()

/** Works out a path once, for all who ask for the same value. */
export function getPathSampler(path: PathValue): PathSampler {
  let sampler = samplers.get(path)
  if (!sampler) samplers.set(path, (sampler = buildSampler(path)))
  return sampler
}

/**
 * A direction as Euler angles in radians, in three.js's default order (`XYZ`).
 * Cameras look along -z. Anything else has its front at +z.
 */
export function rotationOf(
  {yaw, pitch, roll}: LookDirection,
  isCamera: boolean,
): Vec3 {
  const y = isCamera ? yaw : yaw + Math.PI
  const x = isCamera ? pitch : -pitch
  const z = isCamera ? roll : -roll
  // The matrix of turning by y, then x, then z, read back in the other order
  const [sx, cx, sy, cy, sz, cz] = [
    Math.sin(x),
    Math.cos(x),
    Math.sin(y),
    Math.cos(y),
    Math.sin(z),
    Math.cos(z),
  ]
  const m11 = cy * cz + sy * sx * sz
  const m12 = -cy * sz + sy * sx * cz
  const m13 = sy * cx
  const m22 = cx * cz
  const m23 = -sx
  const m32 = sy * sz + cy * sx * cz
  const m33 = cy * cx
  const ry = Math.asin(clamp(m13, -1, 1))
  if (Math.abs(m13) >= 0.9999999) return [Math.atan2(m32, m22), ry, 0]
  const rx = Math.atan2(-m23, m33)
  const rz = Math.atan2(-m12, m11)
  // Of the two ways to write a rotation, the one that is easy to read: turning
  // around is (0, 180°, 0), not (180°, 0, 180°)
  return Math.abs(rx) > Math.PI / 2 && Math.abs(rz) > Math.PI / 2
    ? [halfTurnFrom(rx), halfTurnFrom(-ry), halfTurnFrom(rz)]
    : [rx, ry, rz]
}

const halfTurnFrom = (angle: number) =>
  angle > 0 ? angle - Math.PI : angle + Math.PI
