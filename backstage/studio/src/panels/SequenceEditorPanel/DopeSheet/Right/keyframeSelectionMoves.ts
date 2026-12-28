import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {stateEditors as StateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import type {DopeSheetSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {limitKeyframeGroupTranslate} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  getSequenceStateFromSheet,
  getSequenceVariantOwningTrackInSheetState,
} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'

type SelectedKeyframes = DopeSheetSelection['byObjectKey']

/**
 * Moves the selected keyframes by `translate` seconds, as dragging them does:
 * each track's keys stop together at the sequence's start and end, land on
 * the frame grid and replace any key they end up on.
 */
export function translateSelectedKeyframes(
  stateEditors: typeof StateEditors,
  {
    sheet,
    byObjectKey,
    translate,
    sequenceVariant,
  }: {
    sheet: Sheet
    byObjectKey: SelectedKeyframes
    translate: number
    sequenceVariant: SequenceVariantId
  },
) {
  const {transformKeyframes} =
    stateEditors.coreByProject.historic.sheetsById.sequence
  for (const objectKey of Object.keys(byObjectKey) as ObjectAddressKey[]) {
    const {byTrackId} = byObjectKey[objectKey]!
    for (const trackId of Object.keys(byTrackId)) {
      const {byKeyframeId} = byTrackId[trackId]!
      transformKeyframes({
        trackId,
        keyframeIds: Object.keys(byKeyframeId),
        translate,
        scale: 1,
        origin: 0,
        snappingFunction: getStudioSequence(sheet).closestGridPosition,
        objectKey,
        projectId: sheet.address.projectId,
        sheetId: sheet.address.sheetId,
        sequenceVariant,
      })
    }
  }
}

/** Whether moving by `translate` changes anything, so no empty undo step. */
function canTranslate(
  sheet: Sheet,
  byObjectKey: SelectedKeyframes,
  translate: number,
  activeVariant: SequenceVariantId,
): boolean {
  const {projectId, sheetId} = sheet.address
  const sheetState = val(
    getStudio().atomP.historic.coreByProject[projectId].sheetsById[sheetId],
  )
  const {length} = getStudioSequence(sheet)
  for (const objectKey of Object.keys(byObjectKey) as ObjectAddressKey[]) {
    const {byTrackId} = byObjectKey[objectKey]!
    for (const trackId of Object.keys(byTrackId)) {
      const variant =
        getSequenceVariantOwningTrackInSheetState(
          sheetState,
          objectKey,
          trackId,
          activeVariant,
        ) ?? activeVariant
      const track = getSequenceStateFromSheet(sheetState, variant)
        ?.tracksByObject[objectKey]?.trackData[trackId]
      if (track?.type !== 'BasicKeyframedTrack') continue
      const {byKeyframeId} = byTrackId[trackId]!
      const positions = track.keyframes
        .filter((kf) => byKeyframeId[kf.id])
        .map((kf) => kf.position)
      if (positions.length === 0) continue
      if (limitKeyframeGroupTranslate(positions, translate, length) !== 0) {
        return true
      }
    }
  }
  return false
}

/** Moves the selected keyframes by a number of frames, in one undo step. */
export function nudgeSelectedKeyframes(
  sheet: Sheet,
  byObjectKey: SelectedKeyframes,
  frames: number,
) {
  const translate = frames / getStudioSequence(sheet).subUnitsPerUnit
  const sequenceVariant = getStudioActiveSequenceVariant(sheet.address)
  if (!canTranslate(sheet, byObjectKey, translate, sequenceVariant)) return
  getStudio().transaction(({stateEditors}) => {
    translateSelectedKeyframes(stateEditors, {
      sheet,
      byObjectKey,
      translate,
      sequenceVariant,
    })
  })
}
