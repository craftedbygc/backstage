import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'
import {buildGsapClipTimingsFromSequence} from '@unseenco/backstage-shared/gsap/buildGsapClipTimingsFromSequence'
import {syncGsapClipsAtSequencePosition} from '@unseenco/backstage-shared/gsap/syncGsapClipsAtSequencePosition'

type GsapClipTimingOverride = {
  trackId: SequenceTrackId
  start: number
  duration: number
  cycleDuration?: number
}

/** Re-applies GSAP clip progress at the current sequence playhead (e.g. after clip timing edits). */
export function previewGsapClipsAtCurrentPlayhead(
  sheetObject: SheetObject,
  clipOverride?: GsapClipTimingOverride,
): void {
  const sequence = sheetObject.sheet.publicApi.sequence
  const clips = sequence.getGsapClips().map((item) => {
    if (clipOverride?.trackId !== item.trackId) return item
    const {trackId: _, ...timing} = clipOverride
    return {...item, clip: {...item.clip, ...timing}}
  })
  syncGsapClipsAtSequencePosition(
    val(sequence.pointer.position),
    buildGsapClipTimingsFromSequence(sheetObject.address, clips),
  )
}
