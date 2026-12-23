import type {
  GsapClipTrack,
  GsapTimelineChildClip,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {readGsapCycle} from '@unseenco/backstage-shared/animationLibraries/gsapDuration'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import type {AnimationLibraryPart} from '@unseenco/backstage-shared/animationLibraries/types'
import type {GsapAnimationRegistryEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsapClipLocalToSequence} from '@unseenco/backstage-shared/gsap/gsapClipTime'

/** A clip, or a tween in its timeline, that can be unfolded to its inner timing. */
export type GsapPartsHost = {
  clip: GsapClipTrack
  /** Left out for the clip's own animation. */
  child?: GsapTimelineChildClip
}

export type GsapPartBar = {start: number; duration: number}

/** Float noise, in sequence units. */
const TOLERANCE = 1e-6

function animationOfHost(
  {child}: GsapPartsHost,
  entry: GsapAnimationRegistryEntry | undefined,
): unknown {
  return child ? entry?.timelineChildById?.get(child.childId) : entry?.animation
}

/** The live animation's parts. Empty when it isn't registered or has none. */
export function readGsapHostParts(
  host: GsapPartsHost,
  entry: GsapAnimationRegistryEntry | undefined,
): ReadonlyArray<AnimationLibraryPart> {
  const animation = animationOfHost(host, entry)
  return entry && animation ? adapterForEntry(entry).readParts(animation) : []
}

/**
 * From the seconds of a host's animation to a position on the sequence, through the
 * child's timing and the clip's length, easing and loop.
 */
export function createGsapPartPlacement(
  {clip, child}: GsapPartsHost,
  entry: GsapAnimationRegistryEntry,
): (seconds: number) => number {
  const adapter = adapterForEntry(entry)
  const animation = animationOfHost({clip, child}, entry)
  if (!child) {
    const span = adapter.readDuration(animation)
    return (seconds) => gsapClipLocalToSequence(clip, seconds, span)
  }
  // A GSAP child's `localDuration` covers one cycle, in the other libraries all of them.
  const childLength =
    adapter.library === 'gsap'
      ? readGsapCycle(animation as object)
      : adapter.readDuration(animation)
  const scale = childLength > 0 ? child.localDuration / childLength : 1
  const span = clip.timelineSpan ?? clip.duration
  return (seconds) =>
    gsapClipLocalToSequence(clip, child.localStart + seconds * scale, span)
}

/**
 * A part's bars on the sequence. What a loop shorter than one cycle ends before never
 * plays, so it has no bar.
 */
export function gsapPartBars(
  part: Pick<AnimationLibraryPart, 'segments'>,
  clip: GsapClipTrack,
  toSequence: (seconds: number) => number,
): GsapPartBar[] {
  const clipEnd = clip.cycleDuration ? clip.start + clip.duration : Infinity
  const bars: GsapPartBar[] = []
  for (const {start, duration} of part.segments) {
    const from = toSequence(start)
    if (from > clipEnd - TOLERANCE) continue
    const to = Math.min(toSequence(start + duration), clipEnd)
    bars.push({start: from, duration: Math.max(to - from, 0)})
  }
  return bars
}
