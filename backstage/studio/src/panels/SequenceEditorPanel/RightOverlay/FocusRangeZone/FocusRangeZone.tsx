import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useKeyDown from '@unseenco/backstage/studio/uiComponents/useKeyDown'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {clamp} from 'lodash-es'
import React, {useMemo, useState} from 'react'
import styles from './FocusRange.module.css'
import {focusRangeMinWidthPx} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import FocusRangeStrip from './FocusRangeStrip'
import FocusRangeThumb from './FocusRangeThumb'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

const FocusRangeZone: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const [containerRef, containerNode] = useRefAndState<HTMLElement | null>(null)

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

  useDrag(containerNode, useFocusRangeCreationGestureHandlers(layoutP))

  const isShiftDown = useKeyDown('Shift')

  return usePrism(() => {
    return (
      <div
        ref={containerRef as $IntentionalAny}
        className={styles.zone}
        data-shift={isShiftDown ? '' : undefined}
      >
        <FocusRangeStrip layoutP={layoutP} />
        <FocusRangeThumb thumbType="start" layoutP={layoutP} />
        <FocusRangeThumb thumbType="end" layoutP={layoutP} />
      </div>
    )
  }, [layoutP, existingRangeD, isShiftDown])
}

export default FocusRangeZone

function useFocusRangeCreationGestureHandlers(
  layoutP: Pointer<SequenceEditorPanelLayout>,
) {
  const [isCreating, setIsCreating] = useState(false)

  useCssCursorLock(isCreating, 'dragging', 'ew-resize')

  return useMemo((): Parameters<typeof useDrag>[1] => {
    return {
      debugName: 'FocusRangeZone',
      onDragStart(event) {
        if (!event.shiftKey) {
          return false
        }

        let tempTransaction: CommitOrDiscard | undefined

        const clippedSpaceToUnitSpace = val(layoutP.clippedSpace.toUnitSpace)
        const scaledSpaceToUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
        const sheet = val(layoutP.sheet)
        const sequence = getStudioSequence(sheet)

        const targetElement: HTMLElement = event.target as HTMLElement
        const rect = targetElement!.getBoundingClientRect()
        const startPosInUnitSpace = clippedSpaceToUnitSpace(
          toStudioPx(event.clientX - rect.left),
        )
        const minFocusRangeStripWidth =
          scaledSpaceToUnitSpace(focusRangeMinWidthPx)

        setIsCreating(true)

        return {
          onDrag(dx) {
            const deltaPos = scaledSpaceToUnitSpace(dx)

            let start = startPosInUnitSpace
            let end = startPosInUnitSpace + deltaPos

            ;[start, end] = [
              clamp(start, 0, sequence.length),
              clamp(end, 0, sequence.length),
            ].map((pos) => sequence.closestGridPosition(pos))

            if (end < start) {
              ;[start, end] = [
                Math.max(Math.min(end, start - minFocusRangeStripWidth), 0),
                start,
              ]
            } else if (dx > 0) {
              end = Math.min(
                Math.max(end, start + minFocusRangeStripWidth),
                sequence.length,
              )
            }

            if (tempTransaction) {
              tempTransaction.discard()
            }

            tempTransaction = getStudio().tempTransaction(({stateEditors}) => {
              stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.focusRange.set(
                {
                  ...sheet.address,
                  range: {start, end},
                  enabled: true,
                },
              )
            })
          },
          onDragEnd(dragHappened) {
            setIsCreating(false)
            if (dragHappened && tempTransaction !== undefined) {
              tempTransaction.commit()
            } else if (tempTransaction) {
              tempTransaction.discard()
            }
          },
        }
      },
      lockCSSCursorTo: 'ew-resize',
    }
  }, [layoutP])
}
