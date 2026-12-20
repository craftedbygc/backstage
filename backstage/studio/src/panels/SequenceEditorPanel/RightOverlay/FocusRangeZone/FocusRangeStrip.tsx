import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import React, {useMemo} from 'react'
import styles from './FocusRange.module.css'
import {useLockFrameStampPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

/**
 * Clamps the lower and upper bounds of a range to the lower and upper bounds of the reference range, while maintaining the original width of the range. If the range to be clamped has a greater width than the reference range, then the reference range is returned.
 *
 * @param range - The range bounds to be clamped
 * @param referenceRange - The reference range
 *
 * @returns The clamped bounds.
 *
 * @example
 * ```ts
 * clampRange([-1, 4], [2, 3]) // returns [2, 3]
 * clampRange([-1, 2.5], [2, 3]) // returns [2, 2.5]
 * ```
 */
function clampRange(
  range: [number, number],
  referenceRange: [number, number],
): [number, number] {
  let overflow = 0

  const [start, end] = range
  const [lower, upper] = referenceRange

  if (end - start > upper - lower) return [lower, upper]

  if (start < lower) {
    overflow = 0 - start
  }

  if (end > upper) {
    overflow = upper - end
  }

  return [start + overflow, end + overflow]
}

const FocusRangeStrip: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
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

  const [rangeStripRef, rangeStripNode] = useRefAndState<HTMLElement | null>(
    null,
  )

  const [contextMenu] = useContextMenu(rangeStripNode, {
    menuItems: () => {
      const sheet = val(layoutP.sheet)
      const existingRange = existingRangeD.getValue()
      return [
        {
          type: 'normal',
          label: 'Delete focus range',
          callback: () => {
            getStudio()
              .tempTransaction(({stateEditors}) => {
                stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.focusRange.unset(
                  {
                    ...sheet.address,
                  },
                )
              })
              .commit()
          },
        },
        {
          type: 'normal',
          label: existingRange?.enabled
            ? 'Disable focus range'
            : 'Enable focus range',
          callback: () => {
            if (existingRange !== undefined) {
              getStudio()
                .tempTransaction(({stateEditors}) => {
                  stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.focusRange.set(
                    {
                      ...sheet.address,
                      range: existingRange.range,
                      enabled: !existingRange.enabled,
                    },
                  )
                })
                .commit()
            }
          },
        },
      ]
    },
  })

  const scaledSpaceToUnitSpace = useVal(layoutP.scaledSpace.toUnitSpace)
  const sheet = useVal(layoutP.sheet)

  const gestureHandlers = useMemo((): Parameters<typeof useDrag>[1] => {
    let newStartPosition: number, newEndPosition: number

    return {
      debugName: 'FocusRangeStrip',
      onDragStart(event) {
        let tempTransaction: CommitOrDiscard | undefined
        let existingRange = existingRangeD.getValue()
        if (!existingRange) return false

        const startPosBeforeDrag = existingRange.range.start
        const endPosBeforeDrag = existingRange.range.end
        let dragHappened = false
        const sequence = getStudioSequence(val(layoutP.sheet))

        return {
          onDrag(dx) {
            existingRange = existingRangeD.getValue()
            if (existingRange) {
              dragHappened = true
              const deltaPos = scaledSpaceToUnitSpace(dx)

              const start = startPosBeforeDrag + deltaPos
              let end = endPosBeforeDrag + deltaPos

              if (end < start) {
                end = start
              }

              ;[newStartPosition, newEndPosition] = clampRange(
                [start, end],
                [0, sequence.length],
              ).map((pos) => sequence.closestGridPosition(pos))

              if (tempTransaction) {
                tempTransaction.discard()
              }

              tempTransaction = getStudio().tempTransaction(
                ({stateEditors}) => {
                  stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.focusRange.set(
                    {
                      ...sheet.address,
                      range: {
                        start: newStartPosition,
                        end: newEndPosition,
                      },
                      enabled: existingRange?.enabled ?? true,
                    },
                  )
                },
              )
            }
          },
          onDragEnd() {
            if (existingRange) {
              if (dragHappened && tempTransaction !== undefined) {
                tempTransaction.commit()
              } else if (tempTransaction) {
                tempTransaction.discard()
              }
            }
          },
        }
      },

      lockCSSCursorTo: 'grabbing',
    }
  }, [sheet, scaledSpaceToUnitSpace])

  const [isDragging] = useDrag(rangeStripNode, gestureHandlers)

  useLockFrameStampPosition(isDragging, -1)

  return usePrism(() => {
    const existingRange = existingRangeD.getValue()

    const range = existingRange?.range || {start: 0, end: 0}
    let startX = val(layoutP.clippedSpace.fromUnitSpace)(range.start)
    let endX = val(layoutP.clippedSpace.fromUnitSpace)(range.end)

    if (startX < 0) {
      startX = 0
    }

    if (endX > val(layoutP.clippedSpace.width)) {
      endX = val(layoutP.clippedSpace.width)
    }

    // Laid out by width rather than scaled, so the pill's rounded ends and
    // outline keep their shape.
    const width = Math.max(endX - startX, 0)

    if (!existingRange) return <></>

    return (
      <>
        {contextMenu}
        <div
          id="range-strip"
          className={styles.strip}
          data-off={existingRange.enabled ? undefined : ''}
          data-dragging={isDragging ? '' : undefined}
          ref={rangeStripRef as $IntentionalAny}
          style={{
            transform: `translateX(${startX}px)`,
            width: `${width}px`,
          }}
        />
      </>
    )
  }, [layoutP, rangeStripRef, existingRangeD, contextMenu, isDragging])
}

export default FocusRangeStrip
