import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {Interpolator, PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  $IntentionalAny,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import UnitBezier from 'timing-function/lib/UnitBezier'
import {createEase} from './keyframeEase'

/**
 * The part of a track between two neighbouring keyframes, or before the first keyframe, or after the last one.
 */
type ISegment = {
  /** Inclusive */
  validFrom: number
  /** Exclusive */
  validTo: number
  valueAt: (position: number) => $IntentionalAny
}

type IKeyframedTrackReader = (
  keyframes: Keyframe[] | undefined,
  position: number,
) => $IntentionalAny

/**
 * Returns a function that reads the value of a keyframed prop at a position, or `undefined` if there are no keyframes.
 * It remembers the last segment and value it read, so use one reader per track.
 */
export default function createKeyframedTrackReader(
  propConfig: PropTypeConfig,
): IKeyframedTrackReader {
  let lastKeyframes: Keyframe[] | undefined
  let lastPosition = NaN
  let lastValue: $IntentionalAny
  let segment: ISegment | undefined

  const sanitize = (value: SerializableValue): $IntentionalAny => {
    const sanitized = (
      propConfig.deserializeAndSanitize as (v: unknown) => unknown
    )(value)
    return sanitized === undefined ? propConfig.default : sanitized
  }
  let lastRaw: SerializableValue
  let lastSanitized: $IntentionalAny
  // Two neighbouring segments can hold the value of the same keyframe, which shouldn't look like a change either
  const sanitizeHeld = (value: SerializableValue): $IntentionalAny => {
    if (value === undefined || value !== lastRaw) {
      lastSanitized = sanitize(value)
      lastRaw = value
    }
    return lastSanitized
  }

  const getSegment = (keyframes: Keyframe[], position: number): ISegment => {
    const index = getIndexOfKeyframeAtPosition(keyframes, position)
    const left = keyframes[index]
    const right = keyframes[index + 1]

    if (!left || !right || !left.connectedRight) {
      const value = sanitizeHeld((left ?? right).value)
      return {
        validFrom: left ? left.position : -Infinity,
        validTo: right ? right.position : Infinity,
        valueAt: () => value,
      }
    }

    const leftValue = sanitize(left.value)
    const rightValue = sanitize(right.value)
    const interpolate = (
      propConfig as Extract<PropTypeConfig, {interpolate: $IntentionalAny}>
    ).interpolate as Interpolator<$IntentionalAny>
    const ease = getEasing(left, right)
    const duration = right.position - left.position

    return {
      validFrom: left.position,
      validTo: right.position,
      valueAt: (position) =>
        interpolate(
          leftValue,
          rightValue,
          ease((position - left.position) / duration),
        ),
    }
  }

  return (keyframes, position) => {
    if (!keyframes || keyframes.length === 0) return undefined

    if (keyframes !== lastKeyframes) {
      lastKeyframes = keyframes
      segment = undefined
    } else if (position === lastPosition) {
      // Values can be objects (like colors), so return the same one to keep them from looking changed
      return lastValue
    }
    lastPosition = position

    if (
      !segment ||
      position < segment.validFrom ||
      segment.validTo <= position
    ) {
      segment = getSegment(keyframes, position)
    }
    return (lastValue = segment.valueAt(position))
  }
}

/**
 * @returns the index of the last keyframe whose position is not after `position`, or `-1` if they all are.
 */
function getIndexOfKeyframeAtPosition(
  keyframes: Keyframe[],
  position: number,
): number {
  let low = 0
  let high = keyframes.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (keyframes[middle].position <= position) {
      low = middle + 1
    } else {
      high = middle
    }
  }
  return low - 1
}

const linear = (progression: number) => progression

function getEasing(
  left: Keyframe,
  right: Keyframe,
): (progression: number) => number {
  // 'hold'
  if (left.type && left.type !== 'bezier') return Math.floor
  if (left.ease) return createEase(left.ease)

  if (
    left.handles[2] === left.handles[3] &&
    right.handles[0] === right.handles[1]
  ) {
    return linear
  }

  const solver = new UnitBezier(
    left.handles[2],
    left.handles[3],
    right.handles[0],
    right.handles[1],
  )
  return (progression) => solver.solveSimple(progression)
}
