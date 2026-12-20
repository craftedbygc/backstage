import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import React, {useMemo, useRef} from 'react'
import styles from './Markers.module.css'
import {useLockFrameStampPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceMarkerId} from '@unseenco/backstage-shared/utils/ids'
import type {SheetAddress} from '@unseenco/backstage-shared/utils/addresses'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {StudioHistoricStateSequenceEditorMarker} from '@unseenco/backstage/studio/store/types'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {DopeSnapHitZone} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnapHitZoneUI'
import {
  snapToAll,
  snapToNone,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import MarkerEditorPopover from './MarkerEditorPopover'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'

type IMarkerDotProps = {
  layoutP: Pointer<SequenceEditorPanelLayout>
  markerId: SequenceMarkerId
}

const MarkerDot: React.FC<IMarkerDotProps> = ({layoutP, markerId}) => {
  const sheetAddress = useVal(layoutP.sheet.address)
  const marker = useVal(
    getStudio().atomP.historic.projects.stateByProjectId[sheetAddress.projectId]
      .stateBySheetId[sheetAddress.sheetId].sequenceEditor.markerSet.byId[
      markerId
    ],
  )
  if (!marker) {
    // 1/10 maybe this is normal if React tries to re-render this with
    // out of date data. (e.g. Suspense / Transition stuff?)
    return null
  }

  // check marker in viewable bounds
  const clippedSpaceWidth = useVal(layoutP.clippedSpace.width)
  const clippedSpaceFromUnitSpace = useVal(layoutP.clippedSpace.fromUnitSpace)
  const clippedSpaceMarkerX = clippedSpaceFromUnitSpace(marker.position)

  const outsideClipDims =
    clippedSpaceMarkerX <= 0 || clippedSpaceMarkerX > clippedSpaceWidth

  // If outside the clip space, we want to hide the marker dot. We
  // hide the dot by translating it far away and scaling it to 0.
  // This method of hiding does not cause reflow/repaint.
  const translateX = outsideClipDims ? -10000 : clippedSpaceMarkerX
  const scale = outsideClipDims ? 0 : 1

  return (
    <div
      className={styles.marker}
      style={{
        top: transportStripHeight,
        zIndex: zIndexes.marker,
        transform: `translateX(${translateX}px) scale(${scale})`,
      }}
    >
      <div className={styles.line} style={{top: topStripHeight}} />
      <MarkerDotVisible marker={marker} layoutP={layoutP} />
    </div>
  )
}

export default MarkerDot

type IMarkerDotVisibleProps = {
  layoutP: Pointer<SequenceEditorPanelLayout>
  marker: StudioHistoricStateSequenceEditorMarker
}

const MarkerDotVisible: React.FC<IMarkerDotVisibleProps> = ({
  layoutP,
  marker,
}) => {
  const sheetAddress = useVal(layoutP.sheet.address)

  const [markRef, markNode] = useRefAndState<HTMLDivElement | null>(null)

  const [contextMenu] = useMarkerContextMenu(markNode, {
    sheetAddress,
    markerId: marker.id,
  })

  const [isDragging] = useDragMarker(markNode, {
    layoutP,
    marker,
  })

  const {
    node: popoverNode,
    toggle: togglePopover,
    close: closePopover,
  } = usePopover({debugName: 'MarkerPopover'}, () => {
    return (
      <BasicPopover showPopoverEdgeTriangle={true}>
        <MarkerEditorPopover
          marker={marker}
          layoutP={layoutP}
          onRequestClose={closePopover}
        />
      </BasicPopover>
    )
  })

  return (
    <>
      {contextMenu}
      {popoverNode}
      <Tooltip content={marker.label ? `Marker: ${marker.label}` : 'Marker'}>
        <DopeSnapHitZone
          ref={markRef}
          className={styles.hit}
          style={{top: topStripHeight - 12}}
          onClick={(e) => {
            togglePopover(e, markRef.current!)
          }}
          isDragging={isDragging}
          position={marker.position}
          snaps="except-markers"
        />
      </Tooltip>
      <div className={styles.mk} style={{top: topStripHeight - 12}}>
        <i className={styles.icon} />
        {marker.label ? (
          <span className={styles.label}>{marker.label}</span>
        ) : null}
      </div>
    </>
  )
}

function useMarkerContextMenu(
  node: HTMLElement | null,
  options: {
    sheetAddress: SheetAddress
    markerId: SequenceMarkerId
  },
) {
  return useContextMenu(node, {
    menuItems() {
      return [
        {
          type: 'normal',
          label: 'Remove marker',
          danger: true,
          callback: () => {
            getStudio().transaction(({stateEditors}) => {
              stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.removeMarker(
                {
                  sheetAddress: options.sheetAddress,
                  markerId: options.markerId,
                },
              )
            })
          },
        },
      ]
    },
  })
}

function useDragMarker(
  node: HTMLDivElement | null,
  props: {
    layoutP: Pointer<SequenceEditorPanelLayout>
    marker: StudioHistoricStateSequenceEditorMarker
  },
): [isDragging: boolean] {
  const propsRef = useRef(props)
  propsRef.current = props

  const useDragOpts = useMemo<DragOpts>(() => {
    return {
      debugName: `MarkerDot/useDragMarker (${props.marker.id})`,
      onDragStart(_event) {
        const markerAtStartOfDrag = propsRef.current.marker
        const toUnitSpace = val(props.layoutP.scaledSpace.toUnitSpace)
        let tempTransaction: CommitOrDiscard | undefined

        snapToAll()

        return {
          onDrag(dx, _dy, event) {
            const original = markerAtStartOfDrag
            const newPosition = Math.max(
              // check if our event hoversover a [data-pos] element
              DopeSnap.checkIfMouseEventSnapToPos(event, {
                ignore: node,
              }) ??
                // if we don't find snapping target, check the distance dragged + original position
                original.position + toUnitSpace(dx),
              // sanitize to minimum of zero
              0,
            )

            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.replaceMarkers(
                {
                  sheetAddress: val(props.layoutP.sheet.address),
                  markers: [{...original, position: newPosition}],
                  snappingFunction: getStudioSequence(val(props.layoutP.sheet))
                    .closestGridPosition,
                },
              )
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) tempTransaction?.commit()
            else tempTransaction?.discard()

            snapToNone()
          },
        }
      },
    }
  }, [])

  const [isDragging] = useDrag(node, useDragOpts)

  useLockFrameStampPosition(isDragging, props.marker.position)
  useCssCursorLock(
    isDragging,
    'draggingPositionInSequenceEditor draggingMarker',
    'ew-resize',
  )

  return [isDragging]
}
