import type {
  GsapClipTrack,
  GsapTimelineChildClip,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  prepareGsapClipSyncGroups,
  syncPreparedGsapClipGroupsAtPosition,
} from './prepareGsapClipSync'

export type GsapClipTiming = {
  /** From {@link sheetObjectAddressKey} / {@link sheetObjectAddressKeyFromParts}. */
  sheetObjectAddressKey: string
  gsapAnimationId: string
  start: number
  duration: number
  timelineChildren?: ReadonlyArray<GsapTimelineChildClip>
  timelineSpan?: number
  ease?: GsapClipTrack['ease']
  cycleDuration?: number
}

/** Updates registered GSAP tween progress for each clip at `sequencePosition`. */
export function syncRegisteredGsapAnimationsForClips(
  sequencePosition: number,
  clips: ReadonlyArray<GsapClipTiming>,
): void {
  const groups = prepareGsapClipSyncGroups(clips)
  syncPreparedGsapClipGroupsAtPosition(sequencePosition, groups, true)
}
