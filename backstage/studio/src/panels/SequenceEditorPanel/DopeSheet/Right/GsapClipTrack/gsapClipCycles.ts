import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import type {GsapAnimationRegistryEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import type {GsapClipTimeMapping} from '@unseenco/backstage-shared/gsap/gsapClipTime'
import {
  gsapClipCycles,
  gsapClipRepeatPositions,
} from '@unseenco/backstage-shared/gsap/gsapClipTime'

/** How close to a whole cycle a dragged edge snaps: half a snap target. */
const SNAP_PX = 6
/** Repeats closer together than this aren't marked: they would fill the bar. */
const MIN_MARK_GAP_PX = 5

/**
 * The cycle a clip has once it is resized: the saved one, or the clip's current
 * length for an animation that loops forever but was saved without one. Undefined
 * when resizing stretches the animation.
 */
export function gsapClipCycleWhenResized(
  track: Pick<GsapClipTrack, 'duration' | 'cycleDuration'>,
  entry: GsapAnimationRegistryEntry | undefined,
): number | undefined {
  if (track.cycleDuration) return track.cycleDuration
  return entry?.animation && adapterForEntry(entry).isInfinite(entry.animation)
    ? track.duration
    : undefined
}

/** `duration` moved to a whole number of cycles when it is close to one. */
export function snapGsapClipDurationToCycles(
  duration: number,
  cycleDuration: number | undefined,
  toUnitSpace: (px: number) => number,
): number {
  if (!cycleDuration) return duration
  const whole =
    Math.max(1, Math.round(duration / cycleDuration)) * cycleDuration
  // Short cycles leave room between the snap points.
  const reach = Math.min(toUnitSpace(SNAP_PX), cycleDuration / 4)
  return Math.abs(whole - duration) <= reach ? whole : duration
}

/** Where a clip's bar is marked for each repeat, in px from its start. */
export function gsapClipRepeatMarks(
  clip: GsapClipTimeMapping,
  fromUnitSpace: (units: number) => number,
): number[] {
  const width = fromUnitSpace(clip.duration) - fromUnitSpace(0)
  if (gsapClipCycles(clip) * MIN_MARK_GAP_PX > width) return []
  const left = fromUnitSpace(clip.start)
  return gsapClipRepeatPositions(clip).map(
    (position) => fromUnitSpace(position) - left,
  )
}
