import React, {useMemo} from 'react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import {usePrismInstance} from '@unseenco/backstage/react'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import {isPropConfSequencable} from '@unseenco/backstage-shared/propTypes/utils'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {getPropClipNote} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {getNearbyKeyframesOfTrack} from '@unseenco/backstage/studio/propEditors/getNearbyKeyframesOfTrack'
import NextPrevKeyframeCursors from '@unseenco/backstage/studio/propEditors/NextPrevKeyframeCursors'
import {propHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/propHasDivergedFromSavedState'
import {getSequenceStateFromSheet} from '@unseenco/backstage-shared/sequence/sequenceVariants'

/**
 * The keyframe arrows and mark of a sequencer prop row (see
 * {@link usePropRowKeyframeNav}). A component of its own, so a keyframe
 * crossing re-renders only this, not the row.
 */
export const PropRowKeyframeNav: React.FC<{
  pointerToProp: Pointer<$IntentionalAny>
  obj: SheetObject
  propConfig: PropTypeConfig_AllSimples
}> = ({pointerToProp, obj, propConfig}) =>
  usePropRowKeyframeNav(pointerToProp, obj, propConfig)

/**
 * The keyframe arrows and mark of a sequencer prop row.
 *
 * The Details pane's editing tools carry the prop's live value, so a row that
 * used them re-rendered on every frame of playback. This prism reads the
 * playhead too, but returns the same element until the keyframe under the
 * playhead, the previous or next keyframe, or the unsaved flag change, so
 * `usePrismInstance` skips the render in between.
 */
export function usePropRowKeyframeNav(
  pointerToProp: Pointer<$IntentionalAny>,
  obj: SheetObject,
  propConfig: PropTypeConfig_AllSimples,
): React.ReactElement | null {
  const der = useMemo(
    () =>
      prism((): React.ReactElement | null => {
        if (!isPropConfSequencable(propConfig) || isBackstageLiteStudio()) {
          return null
        }
        const pathToProp = getPointerParts(pointerToProp).path
        const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)
        const trackId = getDeep(
          val(
            obj.template.getMapOfValidSequenceTracks_forStudio(activeVariant),
          ),
          pathToProp,
        )
        if (typeof trackId !== 'string') return null
        const sequenceTrackId = trackId as SequenceTrackId
        const trackVariant =
          obj.template.getSequenceVariantOwningTrack(
            sequenceTrackId,
            activeVariant,
          ) ?? activeVariant

        const track = prism.sub(
          'track',
          () => {
            const sheetState = val(
              obj.template.project.pointers.historic.sheetsById[
                obj.address.sheetId
              ],
            )
            const data = getSequenceStateFromSheet(sheetState, trackVariant)
              ?.tracksByObject[obj.address.objectKey]?.trackData[
              sequenceTrackId
            ]
            return data?.type === 'BasicKeyframedTrack'
              ? {data, id: sequenceTrackId, sheetObject: obj}
              : undefined
          },
          [sequenceTrackId, trackVariant],
        )

        // Independent of the playhead, so it isn't recomputed on every frame.
        const hasDiverged = prism.sub(
          'diverged',
          () =>
            propHasDivergedFromSavedState(obj, pathToProp, {
              sequenceTrackId,
              trackVariant,
            }),
          [sequenceTrackId, trackVariant],
        )

        const isLocked =
          getPropClipNote(obj, pathToProp, activeVariant)?.mode === 'replace'

        const sequence = getStudioSequence(obj.sheet)
        const nearby = getNearbyKeyframesOfTrack(
          obj,
          track,
          val(sequence.positionPrism),
        )
        const {prev, cur, next} = nearby

        return prism.memo(
          'element',
          () => {
            const toggle = () => {
              if (cur) {
                getStudio()!.transaction((api) => {
                  api.unset(pointerToProp)
                })
              } else {
                getStudio()!.transaction((api) => {
                  api.set(pointerToProp, obj.getValueByPointer(pointerToProp))
                })
              }
            }
            return (
              <NextPrevKeyframeCursors
                inline
                cur={
                  cur
                    ? {type: 'on', itemKey: cur.itemKey, toggle}
                    : {type: 'off', toggle}
                }
                prev={
                  prev && {
                    itemKey: prev.itemKey,
                    position: prev.kf.position,
                    jump: () => {
                      sequence.position = prev.kf.position
                    },
                  }
                }
                next={
                  next && {
                    itemKey: next.itemKey,
                    position: next.kf.position,
                    jump: () => {
                      sequence.position = next.kf.position
                    },
                  }
                }
                hasDivergedFromSavedState={hasDiverged}
                isLocked={isLocked}
              />
            )
          },
          [
            sequence,
            cur?.itemKey,
            prev?.itemKey,
            prev?.kf.position,
            next?.itemKey,
            next?.kf.position,
            hasDiverged,
            isLocked,
          ],
        )
      }),
    [pointerToProp, obj, propConfig],
  )

  return usePrismInstance(der)
}
