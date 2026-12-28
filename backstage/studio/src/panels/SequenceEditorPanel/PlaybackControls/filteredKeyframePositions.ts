import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {prism, val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {calculateSequenceEditorTree} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {SequenceEditorTree_AllRowTypes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {isBasicKeyframedTrack} from '@unseenco/backstage-shared/sequence/trackData'

/**
 * Sorted keyframe positions on the rows the filtered sequencer lists. Rows
 * under a collapsed one count, since it draws their keyframes. The keyframes
 * in an unfolded clip don't: they are in the source's own time.
 */
export function getFilteredKeyframePositions(sheet: Sheet): number[] {
  return prism(() => {
    const positions = new Set<number>()

    const visit = (row: SequenceEditorTree_AllRowTypes) => {
      if (row.type === 'sequenceClip') return
      if (row.type !== 'primitiveProp') {
        if ('children' in row) row.children.forEach(visit)
        return
      }
      const {sheetObject, trackId} = row
      const {projectId, sheetId, objectKey} = sheetObject.address
      const activeVariant = getStudioActiveSequenceVariant(
        sheetObject.sheet.address,
      )
      const variant =
        sheetObject.template.getSequenceVariantOwningTrack(
          trackId,
          activeVariant,
        ) ?? activeVariant
      const sheetState = val(
        getStudio().atomP.historic.coreByProject[projectId].sheetsById[sheetId],
      )
      const track = getSequenceStateFromSheet(sheetState, variant)
        ?.tracksByObject[objectKey]?.trackData[trackId]
      if (track && isBasicKeyframedTrack(track)) {
        for (const kf of track.keyframes) positions.add(kf.position)
      }
    }

    visit(calculateSequenceEditorTree(sheet, getStudio()))
    return [...positions].sort((a, b) => a - b)
  }).getValue()
}
