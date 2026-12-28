import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useMemo, useRef} from 'react'
import styles from './LengthIndicator.module.css'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import getStudio from '@unseenco/backstage/studio/getStudio'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import {
  includeLockFrameStampAttrs,
  useLockFrameStampPosition,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import {
  ChevronLeftOutline,
  ChevronRightOutline,
} from '@unseenco/backstage/studio/uiComponents/icons'
import LengthEditorPopover from './LengthEditorPopover'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'

const coverWidth = 1000

type IProps = {
  layoutP: Pointer<SequenceEditorPanelLayout>
}

const RENDER_OUT_OF_VIEW_X = -10000

/**
 * This appears at the end of the sequence where you can adjust the length of the sequence.
 * Kinda looks like `< >` at the top bar at end of the sequence editor.
 */
const LengthIndicator: React.FC<IProps> = ({layoutP}) => {
  const [nodeRef, node] = useRefAndState<HTMLDivElement | null>(null)
  const [isDragging] = useDragBulge(node, {layoutP})
  const {
    node: popoverNode,
    toggle: togglePopover,
    close: closePopover,
  } = usePopover({debugName: 'LengthIndicator'}, () => {
    return (
      <BasicPopover>
        <LengthEditorPopover layoutP={layoutP} onRequestClose={closePopover} />
      </BasicPopover>
    )
  })

  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    if (isSheetInPageMode(sheet)) {
      return null
    }
    const height = val(layoutP.rightDims.height)

    const sequence = getStudioSequence(sheet)
    const sequenceLength = sequence.length
    const startInUnitSpace = sequenceLength

    let startX = val(layoutP.clippedSpace.fromUnitSpace)(startInUnitSpace)
    let endX = val(layoutP.clippedSpace.width)
    let scaleX: number, translateX: number
    if (startX > endX) {
      translateX = 0
      scaleX = 0
    } else {
      if (startX < 0) {
        startX = 0
      }
      translateX = startX
      scaleX = (endX - startX) / coverWidth
    }

    return (
      <>
        {popoverNode}
        <div
          className={styles.strip}
          data-dragging={isDragging ? '' : undefined}
          style={{
            height: height + 'px',
            zIndex: zIndexes.lengthIndicatorStrip,
            transform: `translateX(${
              translateX === 0 ? RENDER_OUT_OF_VIEW_X : translateX
            }px)`,
          }}
        >
          <div
            className={styles.line}
            style={{top: transportStripHeight + topStripHeight}}
          />
          <div
            ref={nodeRef}
            className={styles.handle}
            style={{top: transportStripHeight, height: topStripHeight}}
            onClick={(e) => {
              togglePopover(e, node!)
            }}
            {...includeLockFrameStampAttrs('hide')}
          >
            <ChevronLeftOutline />
            <ChevronRightOutline />
          </div>
          <div
            className={styles.tip}
            style={{top: transportStripHeight + topStripHeight + 4}}
          >
            Sequence length:{' '}
            {sequence.positionFormatter.formatBasic(sequenceLength)}
          </div>
        </div>
        <div
          className={styles.past}
          title="Length"
          style={{
            height: height + 'px',
            zIndex: zIndexes.lengthIndicatorCover,
            transform: `translateX(${translateX}px) scale(${scaleX}, 1)`,
          }}
        />
      </>
    )
  }, [layoutP, nodeRef, isDragging, popoverNode])
}

function useDragBulge(
  node: HTMLDivElement | null,
  props: IProps,
): [isDragging: boolean] {
  const propsRef = useRef(props)
  propsRef.current = props

  const gestureHandlers = useMemo<Parameters<typeof useDrag>[1]>(() => {
    return {
      debugName: 'LengthIndicator/useDragBulge',
      lockCSSCursorTo: 'ew-resize',
      onDragStart(event) {
        let tempTransaction: CommitOrDiscard | undefined

        const propsAtStartOfDrag = propsRef.current
        const sheet = val(propsRef.current.layoutP.sheet)
        const initialLength = getStudioSequence(sheet).length

        const toUnitSpace = val(
          propsAtStartOfDrag.layoutP.scaledSpace.toUnitSpace,
        )

        return {
          onDrag(dx, dy, event) {
            const delta = toUnitSpace(dx)
            if (tempTransaction) {
              tempTransaction.discard()
              tempTransaction = undefined
            }
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.coreByProject.historic.sheetsById.sequence.setLength(
                {
                  ...sheet.address,
                  sequenceVariant: getStudioActiveSequenceVariant(
                    sheet.address,
                  ),
                  length: initialLength + delta,
                },
              )
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) {
              if (tempTransaction) {
                tempTransaction.commit()
              }
            } else {
              if (tempTransaction) {
                tempTransaction.discard()
              }
            }
          },
        }
      },
    }
  }, [])

  const [isDragging] = useDrag(node, gestureHandlers)
  useLockFrameStampPosition(isDragging, -1)

  return [isDragging]
}

export default LengthIndicator
