import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {useVal} from '@unseenco/backstage/react'
import type {IRange} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import mapValues from 'lodash-es/mapValues'
import React, {useCallback, useMemo, useState} from 'react'
import styles from './RightOverlay.module.css'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {includeLockFrameStampAttrs} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'

/**
 * The little scrollbar on the bottom of the Right side
 */
const HorizontalScrollbar: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const unitPosToHumanReadablePos = useCallback((n: number) => n.toFixed(2), [])

  // const dd = usePrism(() => getStudioSequence(val(layoutP.sheet)).positionFormatter.formatForPlayhead, [layoutP])

  const relevantValuesD = useMemo(
    () =>
      prism(() => {
        const rightWidth = val(layoutP.rightDims.width) - 25
        const clippedSpaceRange = val(layoutP.clippedSpace.range)
        const sheet = val(layoutP.sheet)
        const sequenceLength = getStudioSequence(sheet).length
        const pageMode = isSheetInPageMode(sheet)

        const assumedLengthOfSequence = pageMode
          ? sequenceLength
          : Math.max(clippedSpaceRange.end, sequenceLength)

        const rangeStartX =
          (clippedSpaceRange.start / assumedLengthOfSequence) * rightWidth

        const rangeEndX =
          (clippedSpaceRange.end / assumedLengthOfSequence) * rightWidth

        return {
          rightWidth,
          clippedSpaceRange,
          sequenceLength,
          assumedLengthOfSequence,
          rangeStartX,
          rangeEndX,
          bottom: val(layoutP.horizontalScrollbarDims.bottom),
        }
      }),
    [layoutP],
  )
  const {rangeStartX, rangeEndX, clippedSpaceRange, bottom} =
    useVal(relevantValuesD)

  const [beingDragged, setBeingDragged] = useState<
    'nothing' | 'both' | 'start' | 'end'
  >('nothing')

  const handles = useMemo(() => {
    let valuesBeforeDrag = val(relevantValuesD)
    let noteValuesBeforeDrag = () => {
      valuesBeforeDrag = val(relevantValuesD)
    }

    const deltaXToDeltaPos = (dx: number): number => {
      const asAFractionOfRightWidth = dx / valuesBeforeDrag.rightWidth
      return asAFractionOfRightWidth * valuesBeforeDrag.assumedLengthOfSequence
    }

    const self = {
      onRangeDragStart() {
        noteValuesBeforeDrag()
        return {
          onDrag(dx: number) {
            setBeingDragged('both')
            const deltaPosInUnitSpace = deltaXToDeltaPos(dx)

            const newRange: IRange = mapValues(
              valuesBeforeDrag.clippedSpaceRange,
              (p) => p + deltaPosInUnitSpace,
            )

            val(layoutP.clippedSpace.setRange)(newRange)
          },
          onDragEnd() {
            setBeingDragged('nothing')
          },
        }
      },

      onRangeStartDragStart() {
        noteValuesBeforeDrag()
        return {
          onDrag(dx: number) {
            setBeingDragged('start')

            const deltaPosInUnitSpace = deltaXToDeltaPos(dx)

            const newRange: IRange = {
              start:
                valuesBeforeDrag.clippedSpaceRange.start + deltaPosInUnitSpace,
              end: valuesBeforeDrag.clippedSpaceRange.end,
            }

            if (newRange.start > newRange.end - 1) {
              newRange.start = newRange.end - 1
            }

            if (newRange.start <= 0) {
              newRange.start = 0
            }

            val(layoutP.clippedSpace.setRange)(newRange)
          },
          onDragEnd() {
            setBeingDragged('nothing')
          },
        }
      },

      onRangeEndDragStart() {
        noteValuesBeforeDrag()
        return {
          onDrag(dx: number) {
            setBeingDragged('end')

            const deltaPosInUnitSpace = deltaXToDeltaPos(dx)

            const newRange: IRange = {
              start: valuesBeforeDrag.clippedSpaceRange.start,
              end: valuesBeforeDrag.clippedSpaceRange.end + deltaPosInUnitSpace,
            }

            if (newRange.end < newRange.start + 1) {
              newRange.end = newRange.start + 1
            }

            if (newRange.end >= valuesBeforeDrag.assumedLengthOfSequence) {
              newRange.end = valuesBeforeDrag.assumedLengthOfSequence
            }

            val(layoutP.clippedSpace.setRange)(newRange)
          },
          onDragEnd() {
            setBeingDragged('nothing')
          },
        }
      },
    }

    return self
  }, [layoutP, relevantValuesD])

  const [rangeDragNode, setRangeDragNode] = useState<HTMLDivElement | null>(
    null,
  )
  useDrag(rangeDragNode, {
    debugName: 'HorizontalScrollbar/onRangeDrag',
    onDragStart: handles.onRangeDragStart,
    lockCSSCursorTo: 'ew-resize',
  })

  const [rangeStartDragNode, setRangeStartDragNode] =
    useState<HTMLDivElement | null>(null)
  useDrag(rangeStartDragNode, {
    debugName: 'HorizontalScrollbar/onRangeStartDrag',
    onDragStart: handles.onRangeStartDragStart,
    lockCSSCursorTo: 'w-resize',
  })

  const [rangeEndDragNode, setRangeEndDragNode] =
    useState<HTMLDivElement | null>(null)
  useDrag(rangeEndDragNode, {
    debugName: 'HorizontalScrollbar/onRangeEndDrag',
    onDragStart: handles.onRangeEndDragStart,
    lockCSSCursorTo: 'e-resize',
  })

  return (
    <div
      className={styles.scrollbar}
      style={{bottom: bottom + 8 + 'px', zIndex: zIndexes.horizontalScrollbar}}
      {...includeLockFrameStampAttrs('hide')}
    >
      <div className={styles.scrollThread}>
        <div
          ref={setRangeDragNode}
          className={styles.scrollBar}
          style={{
            width: `${rangeEndX - rangeStartX}px`,
            transform: `translate3d(${rangeStartX}px, 0, 0)`,
          }}
        />
        <div
          ref={setRangeStartDragNode}
          className={styles.scrollHandle}
          data-side="start"
          style={{transform: `translate3d(${rangeStartX}px, 0, 0)`}}
        >
          <div
            className={styles.scrollTip}
            data-active={
              beingDragged === 'both' || beingDragged === 'start'
                ? ''
                : undefined
            }
          >
            {unitPosToHumanReadablePos(clippedSpaceRange.start)}
          </div>
        </div>
        <div
          ref={setRangeEndDragNode}
          className={styles.scrollHandle}
          data-side="end"
          style={{transform: `translate3d(${rangeEndX}px, 0, 0)`}}
        >
          <div
            className={styles.scrollTip}
            data-active={
              beingDragged === 'both' || beingDragged === 'end' ? '' : undefined
            }
          >
            {unitPosToHumanReadablePos(clippedSpaceRange.end)}
          </div>
        </div>
      </div>
    </div>
  )
}

export default HorizontalScrollbar
