import type {
  GsapClipBaselineTiming,
  GsapClipTrack,
  GsapTimelineChildClip,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {GsapAnimationRegistryEntry} from './gsapAnimationRegistry'
import {gsapClipDurationsForResetSpan} from './gsapClipTime'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import {introspectTimelineChildren} from '@unseenco/backstage-shared/animationLibraries/timelineChildren'

function cloneTimelineChildren(
  children: GsapTimelineChildClip[],
): GsapTimelineChildClip[] {
  return children.map((c) => ({...c}))
}

export function buildGsapClipBaselineTiming(p: {
  duration: number
  timelineSpan?: number
  timelineChildren?: GsapTimelineChildClip[]
  cycleDuration?: number
}): GsapClipBaselineTiming {
  const duration = Math.max(p.duration, 0.01)
  const baseline: GsapClipBaselineTiming = {duration}
  if (p.cycleDuration) baseline.cycleDuration = p.cycleDuration
  if (p.timelineChildren && p.timelineChildren.length > 0) {
    baseline.timelineSpan = p.timelineSpan ?? duration
    baseline.timelineChildren = cloneTimelineChildren(p.timelineChildren)
  }
  return baseline
}

function baselineTimingFromRegistryEntry(
  entry: GsapAnimationRegistryEntry,
): GsapClipBaselineTiming | undefined {
  if (entry.originalTiming) {
    return {
      duration: entry.originalTiming.duration,
      timelineSpan: entry.originalTiming.timelineSpan,
      timelineChildren: entry.originalTiming.timelineChildren
        ? cloneTimelineChildren(entry.originalTiming.timelineChildren)
        : undefined,
    }
  }
  if (!entry.animation) return undefined
  const adapter = adapterForEntry(entry)
  const duration =
    entry.defaultDuration ?? adapter.readDuration(entry.animation)
  const timelineChildren = introspectTimelineChildren(adapter, entry.animation)
  if (timelineChildren.length > 0) {
    return buildGsapClipBaselineTiming({
      duration,
      timelineSpan: adapter.readDuration(entry.animation),
      timelineChildren,
    })
  }
  return buildGsapClipBaselineTiming({duration})
}

export function resolveGsapClipBaselineTiming(
  track: GsapClipTrack,
  entry?: GsapAnimationRegistryEntry,
): GsapClipBaselineTiming | undefined {
  if (track.baselineTiming) {
    return buildGsapClipBaselineTiming(track.baselineTiming)
  }
  const baseline = entry && baselineTimingFromRegistryEntry(entry)
  if (
    baseline &&
    entry?.animation &&
    adapterForEntry(entry).isInfinite(entry.animation)
  ) {
    baseline.cycleDuration = baseline.duration
  }
  return baseline
}

/** Restores sequence clip timing from baseline and removes its easing; does not change {@link GsapClipTrack.start}. */
export function applyGsapClipBaselineToTrack(
  track: GsapClipTrack,
  baseline: GsapClipBaselineTiming,
): void {
  track.duration = Math.max(baseline.duration, 0.01)
  delete track.ease
  if (baseline.cycleDuration) track.cycleDuration = baseline.cycleDuration
  else delete track.cycleDuration
  if (baseline.timelineChildren && baseline.timelineChildren.length > 0) {
    track.timelineChildren = cloneTimelineChildren(baseline.timelineChildren)
    track.timelineSpan = Math.max(
      baseline.timelineSpan ?? baseline.duration,
      0.01,
    )
  } else {
    delete track.timelineChildren
    delete track.timelineSpan
  }
}

function baselineDurationSeconds(duration: number): number {
  return Math.max(duration, 0.01)
}

function baselineTimelineSpanSeconds(baseline: GsapClipBaselineTiming): number {
  return Math.max(baseline.timelineSpan ?? baseline.duration, 0.01)
}

function trackTimelineSpanSeconds(track: GsapClipTrack): number {
  return Math.max(track.timelineSpan ?? track.duration, 0.01)
}

function timelineChildTimingMatches(
  trackChild: GsapTimelineChildClip,
  baselineChild: GsapTimelineChildClip,
): boolean {
  return (
    trackChild.localStart === baselineChild.localStart &&
    trackChild.localDuration === baselineChild.localDuration
  )
}

/** True when the clip is eased, or its duration / timeline span / child local timing differs from baseline. */
export function gsapClipTimingDeviatesFromBaseline(
  track: GsapClipTrack,
  baseline: GsapClipBaselineTiming,
): boolean {
  if (track.ease) return true

  if (track.duration !== baselineDurationSeconds(baseline.duration)) {
    return true
  }

  // Without a saved cycle, a clip plays one over its length.
  if (
    (track.cycleDuration ?? track.duration) !==
    (baseline.cycleDuration ?? baselineDurationSeconds(baseline.duration))
  ) {
    return true
  }

  const baselineChildren = baseline.timelineChildren
  const hasBaselineTimeline =
    baselineChildren !== undefined && baselineChildren.length > 0
  const trackChildren = track.timelineChildren
  const hasTrackTimeline =
    trackChildren !== undefined && trackChildren.length > 0

  if (hasBaselineTimeline !== hasTrackTimeline) {
    return true
  }

  if (!hasBaselineTimeline) {
    return false
  }

  if (
    trackTimelineSpanSeconds(track) !== baselineTimelineSpanSeconds(baseline)
  ) {
    return true
  }

  for (const baselineChild of baselineChildren!) {
    const trackChild = trackChildren!.find(
      (c) => c.childId === baselineChild.childId,
    )
    if (!trackChild || !timelineChildTimingMatches(trackChild, baselineChild)) {
      return true
    }
  }

  return false
}

/** True when the given child's local timing differs from baseline for that child. */
export function gsapTimelineChildTimingDeviatesFromBaseline(
  track: GsapClipTrack,
  childId: string,
  baseline: GsapClipBaselineTiming,
): boolean {
  const baselineChild = baseline.timelineChildren?.find(
    (c) => c.childId === childId,
  )
  const trackChild = track.timelineChildren?.find((c) => c.childId === childId)
  if (!baselineChild || !trackChild) {
    return false
  }
  return !timelineChildTimingMatches(trackChild, baselineChild)
}

/**
 * Puts a child back to its original timing, and shrinks a clip that was lengthened
 * for it.
 *
 * @param timelineSpan - The length of the timeline with the child reset. Not needed when no other child was changed.
 */
export function applyGsapTimelineChildBaselineToTrack(
  track: GsapClipTrack,
  childId: string,
  baseline: GsapClipBaselineTiming,
  timelineSpan?: number,
): boolean {
  const baselineChild = baseline.timelineChildren?.find(
    (c) => c.childId === childId,
  )
  if (!baselineChild || !track.timelineChildren?.length) return false
  const child = track.timelineChildren.find((c) => c.childId === childId)
  if (!child) return false
  child.localStart = baselineChild.localStart
  child.localDuration = baselineChild.localDuration

  const spanBefore = trackTimelineSpanSeconds(track)
  const isOriginal = track.timelineChildren.every((c) => {
    const original = baseline.timelineChildren!.find(
      ({childId}) => childId === c.childId,
    )
    return original !== undefined && timelineChildTimingMatches(c, original)
  })
  const span = isOriginal ? baselineTimelineSpanSeconds(baseline) : timelineSpan
  if (span !== undefined) {
    track.timelineSpan = span
    Object.assign(track, gsapClipDurationsForResetSpan(track, spanBefore, span))
  }
  return true
}
