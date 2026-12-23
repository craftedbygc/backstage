import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {val} from '@unseenco/backstage/dataverse'
import {
  listGsapClipTrackIdsOnSequence,
  resolveGsapAnimationIdForSheetObject,
} from '@unseenco/backstage-shared/gsap/gsapClipOnSequence'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'

/** The clip that plays an object's animation on the active sequence variant. */
export function readGsapClipOnSequence(sheetObject: SheetObject):
  | {
      trackId: SequenceTrackId
      trackData: GsapClipTrack
      sequenceVariant: string
    }
  | undefined {
  const gsapAnimationId = resolveGsapAnimationIdForSheetObject(sheetObject)
  if (!gsapAnimationId) return undefined
  const sequenceVariant = getStudioActiveSequenceVariant(
    sheetObject.sheet.address,
  )
  const sheetState = val(
    sheetObject.template.project.pointers.historic.sheetsById[
      sheetObject.address.sheetId
    ],
  )
  const {objectKey} = sheetObject.address
  const [trackId] = listGsapClipTrackIdsOnSequence(
    sheetState,
    objectKey,
    sequenceVariant,
    gsapAnimationId,
  )
  const trackData =
    trackId &&
    getSequenceStateFromSheet(sheetState, sequenceVariant)?.tracksByObject[
      objectKey
    ]?.trackData[trackId]
  if (!trackData || trackData.type !== 'GsapClipTrack') return undefined
  return {trackId, trackData, sequenceVariant}
}
