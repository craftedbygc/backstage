import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {
  AnimationLibraryAdapter,
  AnimationLibraryChildTiming,
} from '@unseenco/backstage-shared/animationLibraries/types'

/** Writes child start and length straight onto live GSAP children. */
export function writeGsapChildTimings(
  timings: ReadonlyArray<AnimationLibraryChildTiming>,
  childById: ReadonlyMap<string, unknown>,
): boolean {
  let ok = true
  for (const timing of timings) {
    const child = childById.get(timing.childId)
    if (!child) continue
    try {
      const t = child as {
        startTime?: (time: number) => unknown
        duration?: (dur: number) => unknown
      }
      if (typeof t.startTime === 'function') {
        t.startTime(timing.localStart)
      }
      if (typeof t.duration === 'function') {
        t.duration(timing.localDuration)
      }
    } catch {
      ok = false
    }
  }
  return ok
}

export function applyTimelineChildTimingToGsap(
  adapter: AnimationLibraryAdapter,
  rootAnimation: unknown,
  timelineChildren: ReadonlyArray<GsapTimelineChildClip>,
  childById: ReadonlyMap<string, unknown> | undefined,
  onRebuild?: () => unknown,
): boolean {
  if (!timelineChildren.length) return true
  let ok = applyInner(adapter, rootAnimation, timelineChildren, childById)
  if (!ok && onRebuild) {
    const rebuilt = onRebuild()
    if (rebuilt) {
      ok = applyInner(adapter, rebuilt, timelineChildren, childById)
    }
  }
  return ok
}

function applyInner(
  adapter: AnimationLibraryAdapter,
  rootAnimation: unknown,
  timelineChildren: ReadonlyArray<GsapTimelineChildClip>,
  childById: ReadonlyMap<string, unknown> | undefined,
): boolean {
  if (!childById || timelineChildren.length === 0) return true
  return adapter.writeChildTimings(rootAnimation, timelineChildren, childById)
}

export function readTimelineSpanSeconds(
  adapter: AnimationLibraryAdapter,
  rootAnimation: unknown,
  fallback: number,
): number {
  const total = adapter.readDuration(rootAnimation)
  return total > 0 ? total : fallback
}
