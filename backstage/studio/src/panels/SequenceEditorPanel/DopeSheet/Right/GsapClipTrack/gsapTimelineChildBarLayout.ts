import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {GsapClipTimeMapping} from '@unseenco/backstage-shared/gsap/gsapClipTime'
import {
  gsapClipLocalToSequence,
  gsapClipSequenceToLocal,
} from '@unseenco/backstage-shared/gsap/gsapClipTime'

export type ChildTiming = Pick<
  GsapTimelineChildClip,
  'localStart' | 'localDuration'
>

const MIN_DURATION = 0.01

/**
 * Where a child tween plays on the sequence, from its local timeline timing. In an
 * eased clip that is where the playhead really reaches the child's start and end.
 */
export function gsapTimelineChildClipInSequenceSpace(
  parent: GsapClipTimeMapping,
  child: ChildTiming,
  timelineSpanSeconds: number,
): {start: number; duration: number} {
  const start = gsapClipLocalToSequence(
    parent,
    child.localStart,
    timelineSpanSeconds,
  )
  const end = gsapClipLocalToSequence(
    parent,
    child.localStart + child.localDuration,
    timelineSpanSeconds,
  )
  return {start, duration: Math.max(end - start, MIN_DURATION)}
}

/**
 * New timing for a child whose bar's start is dragged to `sequenceStart`. It keeps
 * its local length, so its bar changes width as it moves through an eased clip.
 */
export function moveGsapTimelineChild(
  parent: GsapClipTimeMapping,
  child: ChildTiming,
  timelineSpanSeconds: number,
  sequenceStart: number,
): ChildTiming {
  const current = gsapTimelineChildClipInSequenceSpace(
    parent,
    child,
    timelineSpanSeconds,
  )
  // Converting there and back could change the last digits.
  if (sequenceStart === current.start) return child
  return {
    localStart: Math.max(
      0,
      gsapClipSequenceToLocal(parent, sequenceStart, timelineSpanSeconds),
    ),
    localDuration: child.localDuration,
  }
}

/** New timing for a child whose bar's left edge is dragged to `sequenceStart`. Its end stays. */
export function resizeGsapTimelineChildStart(
  parent: GsapClipTimeMapping,
  child: ChildTiming,
  timelineSpanSeconds: number,
  sequenceStart: number,
): ChildTiming {
  const moved = moveGsapTimelineChild(
    parent,
    child,
    timelineSpanSeconds,
    sequenceStart,
  )
  if (moved === child) return child
  const localEnd = child.localStart + child.localDuration
  const localStart = Math.min(
    moved.localStart,
    Math.max(0, localEnd - MIN_DURATION),
  )
  return {
    localStart,
    localDuration: Math.max(MIN_DURATION, localEnd - localStart),
  }
}

/** New timing for a child whose bar's right edge is dragged to `sequenceEnd`. Its start stays. */
export function resizeGsapTimelineChildEnd(
  parent: GsapClipTimeMapping,
  child: ChildTiming,
  timelineSpanSeconds: number,
  sequenceEnd: number,
): ChildTiming {
  const current = gsapTimelineChildClipInSequenceSpace(
    parent,
    child,
    timelineSpanSeconds,
  )
  if (sequenceEnd === current.start + current.duration) return child
  return {
    localStart: child.localStart,
    localDuration: Math.max(
      MIN_DURATION,
      gsapClipSequenceToLocal(parent, sequenceEnd, timelineSpanSeconds) -
        child.localStart,
    ),
  }
}
