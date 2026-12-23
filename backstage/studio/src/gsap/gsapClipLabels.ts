import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import {labelsHeldByChild} from '@unseenco/backstage-shared/animationLibraries/timelineLabels'
import {applyTimelineChildTimingToGsap} from '@unseenco/backstage-shared/gsap/applyTimelineChildTiming'
import type {GsapAnimationRegistryEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsapClipLocalToSequence} from '@unseenco/backstage-shared/gsap/gsapClipTime'

type GsapClipLabel = {name: string; position: number}

/** Float noise, in sequence units. */
const TOLERANCE = 1e-6

/**
 * Where the labels of a timeline clip are on the sequence, in its first cycle. Read
 * from the live timeline, so empty when that isn't registered.
 */
export function readGsapClipLabels(
  clip: GsapClipTrack,
  entry: GsapAnimationRegistryEntry | undefined,
): GsapClipLabel[] {
  if (!entry?.animation || !clip.timelineChildren?.length) return []
  const span = clip.timelineSpan ?? clip.duration
  return adapterForEntry(entry)
    .readLabels(entry.animation)
    .map(({name, time}) => ({
      name,
      position: gsapClipLocalToSequence(clip, time, span),
    }))
    .filter(({position}) => position <= clip.start + clip.duration + TOLERANCE)
}

/**
 * The labels of a timeline that one of its children can snap to: all but the ones
 * that move with it.
 */
export function readGsapLabelSnapPositionsForChild(
  clip: GsapClipTrack,
  childId: string,
  entry: GsapAnimationRegistryEntry | undefined,
): number[] {
  const labels = readGsapClipLabels(clip, entry)
  if (!entry || labels.length === 0) return []
  // Changes nothing, but which label goes with which child is only known after a write.
  applyTimelineChildTimingToGsap(
    adapterForEntry(entry),
    entry.animation,
    clip.timelineChildren ?? [],
    entry.timelineChildById,
  )
  const held = labelsHeldByChild(entry.timelineChildById?.get(childId))
  return labels
    .filter(({name}) => !held.has(name))
    .map(({position}) => position)
}

export type GsapClipLabelMark = {
  /** Labels at the same time share a mark. */
  names: string[]
  /** Px from the start of the bar. */
  left: number
  /** There is room for the names next to the mark. */
  isNamed: boolean
}

const SAME_PLACE_PX = 1
const EDGE_INSET_PX = 5
/** Of a label's name in the bar, on average. */
const PX_PER_CHARACTER = 6
/** Around a name: from the mark, and to whatever comes next. */
const NAME_PADDING_PX = 18

/**
 * Lays out the marks on a clip's bar.
 *
 * @param nameEnd - Where the clip's own name ends on the bar, in px.
 */
export function layoutGsapClipLabels(
  labels: ReadonlyArray<GsapClipLabel>,
  clip: Pick<GsapClipTrack, 'start' | 'duration'>,
  fromUnitSpace: (units: number) => number,
  nameEnd: number,
): GsapClipLabelMark[] {
  const barStart = fromUnitSpace(clip.start)
  const barWidth = fromUnitSpace(clip.start + clip.duration) - barStart
  const marks: Array<Omit<GsapClipLabelMark, 'isNamed'>> = []
  for (const {name, position} of labels) {
    const left = fromUnitSpace(position) - barStart
    const last = marks[marks.length - 1]
    if (last && left - last.left < SAME_PLACE_PX) last.names.push(name)
    else marks.push({names: [name], left})
  }
  return marks.map((mark, i) => {
    const room = (marks[i + 1]?.left ?? barWidth) - mark.left
    const needed =
      mark.names.join(', ').length * PX_PER_CHARACTER + NAME_PADDING_PX
    return {
      ...mark,
      // Whole flags at the ends of the bar too.
      left: Math.max(
        Math.min(mark.left, barWidth - EDGE_INSET_PX),
        EDGE_INSET_PX,
      ),
      isNamed: mark.left >= nameEnd && room >= needed,
    }
  })
}
