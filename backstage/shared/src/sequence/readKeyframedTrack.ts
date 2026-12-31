import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  $IntentionalAny,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import UnitBezier from 'timing-function/lib/UnitBezier'
import {createEase} from './keyframeEase'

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
  const reader = new KeyframedTrackReader(propConfig)
  return (keyframes, position) => reader.read(keyframes, position)
}

/**
 * See `createKeyframedTrackReader()`. A page reads thousands of tracks on every frame, so the segment it is in is kept
 * in fields here instead of an object with a closure.
 */
export class KeyframedTrackReader {
  private _keyframes: Keyframe[] | undefined = undefined
  private _position = NaN
  private _value: $IntentionalAny = undefined

  // The segment: the part of the track between two neighbouring keyframes, or before the first, or after the last.
  /** Inclusive */
  private _from = Infinity
  /** Exclusive */
  private _to = -Infinity
  private _left: $IntentionalAny = undefined
  private _right: $IntentionalAny = undefined
  /** `undefined` if the segment holds the value of `_left`. */
  private _ease: undefined | ((progression: number) => number) = undefined

  private _lastRaw: SerializableValue | undefined = undefined
  private _lastSanitized: $IntentionalAny = undefined

  constructor(private readonly _propConfig: PropTypeConfig) {}

  read(keyframes: Keyframe[] | undefined, position: number): $IntentionalAny {
    if (!keyframes || keyframes.length === 0) return undefined

    if (keyframes !== this._keyframes) {
      this._keyframes = keyframes
      this._setSegment(keyframes, position)
    } else if (position === this._position) {
      // Values can be objects (like colors), so return the same one to keep them from looking changed
      return this._value
    } else if (position < this._from || this._to <= position) {
      this._setSegment(keyframes, position)
    }
    this._position = position

    const left = this._left
    if (this._ease === undefined) return (this._value = left)
    const progression = this._ease(
      (position - this._from) / (this._to - this._from),
    )
    return (this._value = (
      this._propConfig as Extract<
        PropTypeConfig,
        {interpolate: $IntentionalAny}
      >
    ).interpolate(left as never, this._right as never, progression))
  }

  private _setSegment(keyframes: Keyframe[], position: number) {
    const index = getIndexOfKeyframeAtPosition(keyframes, position)
    const left = keyframes[index]
    const right = keyframes[index + 1]
    this._from = left ? left.position : -Infinity
    this._to = right ? right.position : Infinity

    if (!left || !right || !left.connectedRight) {
      this._left = this._sanitizeHeld((left ?? right).value)
      this._ease = undefined
    } else {
      this._left = this._sanitize(left.value)
      this._right = this._sanitize(right.value)
      this._ease = getEasing(left, right)
    }
  }

  private _sanitize(value: SerializableValue): $IntentionalAny {
    const sanitized = (
      this._propConfig.deserializeAndSanitize as (v: unknown) => unknown
    )(value)
    return sanitized === undefined ? this._propConfig.default : sanitized
  }

  /** Two neighbouring segments can hold the value of the same keyframe, which shouldn't look like a change either. */
  private _sanitizeHeld(value: SerializableValue): $IntentionalAny {
    if (value === undefined || value !== this._lastRaw) {
      this._lastSanitized = this._sanitize(value)
      this._lastRaw = value
    }
    return this._lastSanitized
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
