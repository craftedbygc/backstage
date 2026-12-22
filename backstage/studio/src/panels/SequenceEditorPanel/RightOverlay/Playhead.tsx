import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import clamp from 'lodash-es/clamp'
import React, {useLayoutEffect, useRef, useState} from 'react'
import styles from './Playhead.module.css'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {
  includeLockFrameStampAttrs,
  useLockFrameStampPosition,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import PlayheadPositionPopover from './PlayheadPositionPopover'
import {getIsPlayheadAttachedToFocusRange} from '@unseenco/backstage/studio/UIRoot/useKeyboardShortcuts'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import getStudio from '@unseenco/backstage/studio/getStudio'
import DopeSnap from './DopeSnap'
import {
  snapToAll,
  snapToNone,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {generateSequenceMarkerId} from '@unseenco/backstage-shared/utils/ids'
import useChordial from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {mergeRefs} from 'react-merge-refs'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {syncPageScrollToSequencePosition} from '@unseenco/backstage/studio/sheets/syncPageScrollToSequencePosition'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'

/** Half the head's minimum width (`.head` in `Playhead.module.css`). */
const HEAD_HALF_WIDTH = 23

const Playhead: React.FC<{layoutP: Pointer<SequenceEditorPanelLayout>}> = ({
  layoutP,
}) => {
  const [thumbRef, thumbNode] = useRefAndState<HTMLElement | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<HTMLDivElement>(null)

  // Only what changes the markup goes through React. The position, the time
  // and the snap position change on every frame of playback, so they are
  // written to the DOM directly (below).
  const {isSeeking, isPlayheadAttachedToFocusRange} = usePrism(() => {
    const sequence = getStudioSequence(val(layoutP.sheet))
    return {
      isSeeking: val(layoutP.seeker.isSeeking),
      isPlayheadAttachedToFocusRange: val(
        getIsPlayheadAttachedToFocusRange(sequence),
      ),
    }
  }, [layoutP])

  useLayoutEffect(() => {
    const container = containerRef.current
    const head = thumbNode
    const line = lineRef.current
    if (!container || !head || !line) return

    // One text node, updated in place; and nothing is written that hasn't
    // changed, so a paused playhead costs nothing.
    const label = document.createTextNode('')
    head.replaceChildren(label)
    let last = {display: '\0', transform: '', pos: '', label: '', nudge: 0}
    const write = (p: {
      posInUnitSpace: number
      posInClippedSpace: number
      clippedSpaceWidth: number
      isVisible: boolean
      label: string
    }) => {
      // Near either end the head slides along so it stays over the ruler
      // instead of spilling onto the rows' column or past the panel.
      const nudge = Math.round(
        Math.max(0, HEAD_HALF_WIDTH - p.posInClippedSpace) -
          Math.max(
            0,
            p.posInClippedSpace + HEAD_HALF_WIDTH - p.clippedSpaceWidth,
          ),
      )
      const display = p.isVisible ? '' : 'none'
      const transform = `translate3d(${p.posInClippedSpace}px, 0, 0)`
      const pos = String(p.posInUnitSpace)
      if (display !== last.display) container.style.display = display
      if (transform !== last.transform) container.style.transform = transform
      if (pos !== last.pos) {
        head.setAttribute('data-pos', pos)
        line.setAttribute('data-pos', pos)
      }
      if (p.label !== last.label) label.data = p.label
      if (nudge !== last.nudge) {
        head.style.transform = `translateX(calc(-50% + ${nudge}px))`
      }
      last = {display, transform, pos, label: p.label, nudge}
    }

    return prism(() => {
      const sequence = getStudioSequence(val(layoutP.sheet))
      const posInUnitSpace = sequence.positionPrism.getValue()
      const posInClippedSpace = val(layoutP.clippedSpace.fromUnitSpace)(
        posInUnitSpace,
      )
      const clippedSpaceWidth = val(layoutP.clippedSpace.width)
      return {
        posInUnitSpace,
        posInClippedSpace,
        clippedSpaceWidth,
        isVisible:
          posInClippedSpace >= 0 && posInClippedSpace <= clippedSpaceWidth,
        label: sequence.positionFormatter.formatForPlayhead(
          sequence.closestGridPosition(posInUnitSpace),
        ),
      }
    }).onChange(getStudio().ticker, write, true)
  }, [layoutP, thumbNode])

  const [isDragging, setIsDragging] = useState(false)

  const c = useChordial(() => {
    return {
      menuTitle: 'Playhead',
      invoke: (e) => {
        if (e?.type === 'MouseEvent') {
          popover.open(e.event, thumbRef.current!)
        }
      },
      items: [
        {
          type: 'normal',
          label: 'Place marker',
          callback: () => {
            getStudio().transaction(({stateEditors}) => {
              const sheet = val(layoutP.sheet)
              const sheetSequence = getStudioSequence(sheet)
              stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.replaceMarkers(
                {
                  sheetAddress: sheet.address,
                  markers: [
                    {
                      id: generateSequenceMarkerId(),
                      position: sheetSequence.position,
                    },
                  ],
                  snappingFunction: sheetSequence.closestGridPosition,
                },
              )
            })
          },
        },
      ],
      drag: {
        debugName: 'RightOverlay/Playhead',
        onDragStart() {
          const sequence = getStudioSequence(val(layoutP.sheet))
          const posBeforeSeek = sequence.position
          const scaledSpaceToUnitSpace = val(layoutP.scaledSpace.toUnitSpace)

          const setIsSeeking = val(layoutP.seeker.setIsSeeking)
          setIsSeeking(true)
          setIsDragging(true)

          snapToAll()

          return {
            onDrag(dx, _, event) {
              const deltaPos = scaledSpaceToUnitSpace(dx)

              sequence.position =
                DopeSnap.checkIfMouseEventSnapToPos(event, {
                  ignore: thumbNode,
                  ignorePlayhead: true,
                }) ?? clamp(posBeforeSeek + deltaPos, 0, sequence.length)
              syncPageScrollToSequencePosition(val(layoutP.sheet))
            },
            onDragEnd() {
              setIsSeeking(false)
              setIsDragging(false)
              snapToNone()
            },
          }
        },
      },
    }
  })

  useCssCursorLock(isDragging, 'draggingPositionInSequenceEditor', 'ew-resize')

  useLockFrameStampPosition(useVal(layoutP.seeker.isSeeking) || isDragging, -1)

  const popover = usePopover({debugName: 'Playhead'}, () => {
    return (
      <BasicPopover showPopoverEdgeTriangle={true}>
        <PlayheadPositionPopover
          layoutP={layoutP}
          onRequestClose={popover.close}
        />
      </BasicPopover>
    )
  })

  return (
    <>
      {popover.node}

      <div
        ref={containerRef}
        className={styles.playhead}
        style={{top: transportStripHeight, zIndex: zIndexes.playhead}}
        data-seeking={isSeeking ? '' : undefined}
        data-popover={popover.isOpen ? '' : undefined}
        data-attached={isPlayheadAttachedToFocusRange ? '' : undefined}
        {...includeLockFrameStampAttrs('hide')}
      >
        <div
          ref={lineRef}
          className={styles.line}
          {...DopeSnap.playheadAttrs()}
        />
        <div
          ref={mergeRefs([thumbRef, c.targetRef]) as $IntentionalAny}
          className={styles.head}
          data-testid="Playhead-head"
          {...DopeSnap.playheadAttrs()}
        />
      </div>
    </>
  )
}

export default Playhead
