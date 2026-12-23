/**
 * The keyframes of an unfolded clip's source are on the timeline at the times
 * the clip plays them, but keep the positions they have on their own sheet.
 * These convert between the two, for what the rows share with the rest of the
 * sequencer: snapping and the frame stamp.
 */
import {
  clipToSourceTime,
  sourceToClipTime,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {SequenceClipTimeMap} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {createContext} from 'react'

/** Set around the rows of an unfolded clip's source. */
export const ClipTimeContext = createContext<SequenceClipTimeMap | null>(null)

const ATTR_CLIP_TIME = 'data-clip-time'

/** For the element around those rows. */
export const clipTimeAttrs = ({offset, speed}: SequenceClipTimeMap) => ({
  [ATTR_CLIP_TIME]: `${offset} ${speed}`,
})

function clipTimeOf(el: Element | null | undefined) {
  const attr = el?.closest(`[${ATTR_CLIP_TIME}]`)?.getAttribute(ATTR_CLIP_TIME)
  if (!attr) return undefined
  const [offset, speed] = attr.split(' ').map(Number)
  return {offset, speed}
}

/** From a position that `el` has to one on the sequencer's sheet. */
export function toTimelineTime(el: Element, position: number): number {
  const map = clipTimeOf(el)
  return map ? sourceToClipTime(map, position) : position
}

/** From a position that `from` has to one for `to`. */
export function toTimeOf(
  to: Element | null | undefined,
  from: Element,
  position: number,
): number {
  const map = clipTimeOf(to)
  const onTimeline = toTimelineTime(from, position)
  if (!map) return onTimeline
  return clipTimeOf(from) ? position : clipToSourceTime(map, onTimeline)
}
