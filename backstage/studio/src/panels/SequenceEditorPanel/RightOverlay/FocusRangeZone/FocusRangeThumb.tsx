import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {
  $IntentionalAny,
  IRange,
} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import React, {useMemo} from 'react'
import styles from './FocusRange.module.css'
import {focusRangeMinWidthPx} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import {
  includeLockFrameStampAttrs,
  useLockFrameStampPosition,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

const FocusRangeThumb: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  thumbType: keyof IRange
}> = ({layoutP, thumbType}) => {
  const [hitZoneRef, hitZoneNode] = useRefAndState<HTMLElement | null>(null)

  const existingRangeD = useMemo(
    () =>
      prism(() => {
        const {projectId, sheetId} = val(layoutP.sheet).address
        const existingRange = val(
          getStudio().atomP.ahistoric.projects.stateByProjectId[projectId]
            .stateBySheetId[sheetId].sequence.focusRange,
        )
        return existingRange
      }),
    [layoutP],
  )

  const gestureHandlers = useMemo((): Parameters<typeof useDrag>[1] => {
    return {
      debugName: 'FocusRangeThumb',
      onDragStart() {
        let tempTransaction: CommitOrDiscard | undefined
        let range: IRange

        const sheet = val(layoutP.sheet)
        const sequence = getStudioSequence(sheet)
        const defaultRange = {start: 0, end: sequence.length}
        let existingRange = existingRangeD.getValue() || {
          range: defaultRange,
          enabled: false,
        }
        const focusRangeEnabled = existingRange.enabled

        const posBeforeDrag = existingRange.range[thumbType]
        const scaledSpaceToUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
        const minFocusRangeStripWidth =
          scaledSpaceToUnitSpace(focusRangeMinWidthPx)

        return {
          onDrag(dx, _, event) {
            let newPosition: number
            const snapPos = DopeSnap.checkIfMouseEventSnapToPos(event, {
              ignore: hitZoneNode,
            })

            if (snapPos == null) {
              const deltaPos = scaledSpaceToUnitSpace(dx)
              const oldPosPlusDeltaPos = posBeforeDrag + deltaPos
              newPosition = oldPosPlusDeltaPos
            } else {
              newPosition = snapPos
            }

            range = existingRangeD.getValue()?.range || defaultRange

            // Make sure that the focus range has a minimal width
            if (thumbType === 'start') {
              // Prevent the start thumb from going below 0
              newPosition = Math.max(
                Math.min(newPosition, range['end'] - minFocusRangeStripWidth),
                0,
              )
            } else {
              // Prevent the start thumb from going over the length of the sequence
              newPosition = Math.min(
                Math.max(newPosition, range['start'] + minFocusRangeStripWidth),
                getStudioSequence(sheet).length,
              )
            }

            const newPositionInFrame =
              getStudioSequence(sheet).closestGridPosition(newPosition)

            if (tempTransaction !== undefined) {
              tempTransaction.discard()
            }

            tempTransaction = getStudio().tempTransaction(({stateEditors}) => {
              stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.focusRange.set(
                {
                  ...sheet.address,
                  range: {...range, [thumbType]: newPositionInFrame},
                  enabled: focusRangeEnabled,
                },
              )
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) tempTransaction?.commit()
            else tempTransaction?.discard()
          },
        }
      },
    }
  }, [layoutP])

  const [isDragging] = useDrag(hitZoneNode, gestureHandlers)

  useCssCursorLock(
    isDragging,
    'draggingPositionInSequenceEditor',
    thumbType === 'start' ? 'w-resize' : 'e-resize',
  )

  const existingRange = useVal(existingRangeD)

  useLockFrameStampPosition(isDragging, existingRange?.range[thumbType] ?? 0)

  return usePrism(() => {
    const existingRange = existingRangeD.getValue()
    if (!existingRange) return null
    const {enabled} = existingRange

    const position = existingRange.range[thumbType]

    let posInClippedSpace: number = val(layoutP.clippedSpace.fromUnitSpace)(
      position,
    )

    if (
      posInClippedSpace < 0 ||
      val(layoutP.clippedSpace.width) < posInClippedSpace
    ) {
      posInClippedSpace = -10000
    }

    return (
      <div
        ref={hitZoneRef as $IntentionalAny}
        {...DopeSnap.includePositionSnapAttrs(position)}
        {...includeLockFrameStampAttrs(position)}
        className={styles.thumb}
        data-side={thumbType}
        data-off={enabled ? undefined : ''}
        data-dragging={isDragging ? '' : undefined}
        style={{
          transform: `translate3d(${posInClippedSpace}px, 0, 0)`,
        }}
      />
    )
  }, [layoutP, hitZoneRef, existingRangeD, isDragging])
}

export default FocusRangeThumb
