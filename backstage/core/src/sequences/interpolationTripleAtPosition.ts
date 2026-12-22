import type {
  BasicKeyframedTrack,
  Keyframe,
  TrackData,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import type {IUtilContext} from '@unseenco/backstage-shared/logger'
import type {SerializableValue} from '@unseenco/backstage-shared/utils/types'
import UnitBezier from 'timing-function/lib/UnitBezier'

/** `left` and `right` are not necessarily the same type.  */
export type InterpolationTriple = {
  /** `left` and `right` are not necessarily the same type.  */
  left: SerializableValue
  /** `left` and `right` are not necessarily the same type.  */
  right?: SerializableValue
  progression: number
}

export default function interpolationTripleAtPosition(
  ctx: IUtilContext,
  trackP: Pointer<TrackData | undefined>,
  timeD: Prism<number>,
): Prism<InterpolationTriple | undefined> {
  return prism(() => {
    const track = val(trackP)
    const driverD = prism.memo(
      'driver',
      () => {
        if (!track) {
          return undefinedConstD
        } else if (track.type === 'BasicKeyframedTrack') {
          return _forKeyframedTrack(track, timeD)
        } else if (track.type === 'GsapClipTrack') {
          return undefinedConstD
        } else {
          ctx.logger.error(`Track type not yet supported.`)
          return undefinedConstD
        }
      },
      [track],
    )

    return driverD.getValue()
  })
}

const undefinedConstD = prism(() => undefined)

/**
 * The part of a track between two neighbouring keyframes, or before the first keyframe, or after the last one.
 */
type ISegment = {
  /** Inclusive */
  validFrom: number
  /** Exclusive */
  validTo: number
  tripleAt: (position: number) => InterpolationTriple | undefined
}

function _forKeyframedTrack(
  track: BasicKeyframedTrack,
  timeD: Prism<number>,
): Prism<InterpolationTriple | undefined> {
  return prism(() => {
    const segmentRef = prism.ref<ISegment | undefined>('segment', undefined)
    const time = timeD.getValue()

    let segment = segmentRef.current
    if (!segment || time < segment.validFrom || segment.validTo <= time) {
      segmentRef.current = segment = getSegmentAtPosition(track.keyframes, time)
    }

    return segment.tripleAt(time)
  })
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

function getSegmentAtPosition(
  keyframes: Keyframe[],
  position: number,
): ISegment {
  if (keyframes.length === 0) {
    return {
      validFrom: -Infinity,
      validTo: Infinity,
      tripleAt: () => undefined,
    }
  }

  const index = getIndexOfKeyframeAtPosition(keyframes, position)
  const left = keyframes[index]
  const right = keyframes[index + 1]

  if (!left) return constantSegment(right.value, -Infinity, right.position)
  if (!right) return constantSegment(left.value, left.position, Infinity)
  if (!left.connectedRight) {
    return constantSegment(left.value, left.position, right.position)
  }
  return segmentBetween(left, right)
}

function constantSegment(
  value: SerializableValue,
  validFrom: number,
  validTo: number,
): ISegment {
  // Always returning the same object means nothing gets recalculated while the playhead is in this segment
  const triple: InterpolationTriple = {left: value, progression: 0}
  return {validFrom, validTo, tripleAt: () => triple}
}

function segmentBetween(left: Keyframe, right: Keyframe): ISegment {
  const duration = right.position - left.position

  let ease: (progression: number) => number
  if (!left.type || left.type === 'bezier') {
    const solver = new UnitBezier(
      left.handles[2],
      left.handles[3],
      right.handles[0],
      right.handles[1],
    )
    ease = (progression) => solver.solveSimple(progression)
  } else {
    // 'hold'
    ease = Math.floor
  }

  return {
    validFrom: left.position,
    validTo: right.position,
    tripleAt: (position) => ({
      left: left.value,
      right: right.value,
      progression: ease((position - left.position) / duration),
    }),
  }
}
