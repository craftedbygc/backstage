/** What the strip under a path's clip draws. All times go from 0 to 1. */
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {vectorOf} from '@unseenco/backstage-shared/paths/createPathLook'
import type {PositionOfObject} from '@unseenco/backstage-shared/paths/createPathLook'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {clamp, dot} from '@unseenco/backstage-shared/paths/vec3'

const SPEED_STEPS = 120
const TURN_STEPS = 160

/**
 * How fast the path is, as the points of an SVG polygon in a box of 100 by 100:
 * the fastest it gets is at the top.
 */
export function speedGraph(path: PathValue): string {
  const {timing} = getPathSampler(path)
  const speeds = Array.from({length: SPEED_STEPS + 1}, (_, i) =>
    Math.max(0, timing.speedAt(i / SPEED_STEPS)),
  )
  const fastest = Math.max(...speeds, 1e-9)
  const points = speeds.map(
    (speed, i) =>
      `${((i / SPEED_STEPS) * 100).toFixed(2)},${(100 - (speed / fastest) * 100).toFixed(2)}`,
  )
  return `0,100 ${points.join(' ')} 100,100`
}

export type FastTurn = {
  from: number
  to: number
  /** The most degrees per second in it. */
  speed: number
}

/** The parts where it turns faster than `limit` degrees per second. */
export function findFastTurns(
  path: PathValue,
  positionOf: PositionOfObject,
  /** How long the whole path takes, in seconds. */
  duration: number,
  limit = 120,
): FastTurn[] {
  const sampler = getPathSampler(path)
  const directions = Array.from({length: TURN_STEPS + 1}, (_, i) =>
    vectorOf(sampler.lookAt(i / TURN_STEPS, positionOf)),
  )
  const turns: FastTurn[] = []
  let current: FastTurn | undefined
  for (let i = 0; i < TURN_STEPS; i++) {
    const cos = clamp(dot(directions[i], directions[i + 1]), -1, 1)
    const speed = ((Math.acos(cos) * 180) / Math.PI / duration) * TURN_STEPS
    if (speed <= limit) {
      current = undefined
    } else if (current) {
      current.to = (i + 1) / TURN_STEPS
      current.speed = Math.max(current.speed, speed)
    } else {
      current = {from: i / TURN_STEPS, to: (i + 1) / TURN_STEPS, speed}
      turns.push(current)
    }
  }
  return turns
}
