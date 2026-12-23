import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {sequenceClipRange} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  getDopeSheetSelectionFromLayoutP,
  isSheetObjectSequencerSelected,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_SequenceClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {clampSequenceEditorPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  getClipProblem,
  readClipSourceTracks,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {
  addressOfClip,
  editClip,
  openClipSource,
  removeClip,
  trimClip,
} from '@unseenco/backstage/studio/sequenceClips/editClips'
import {useClipPopover} from '@unseenco/backstage/studio/sequenceClips/ClipPopover'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import React, {useRef} from 'react'
import {gsapClipBarLayoutInScaledSpace} from './GsapClipTrack/gsapClipBarLayout'
import {gsapClipRepeatMarks} from './GsapClipTrack/gsapClipCycles'
import KeyframeSnapTarget, {
  clipEdgeTimes,
  snapPositionsStateD,
} from './KeyframeSnapTarget'
import {
  SequencerClipBar,
  SequencerClipBarEdgeHandle,
  SequencerClipBarLabel,
  SequencerClipBarRepeatMarks,
  SequencerClipBarTrackContainer,
} from './keyframeRowUI/sequencerClipBar'
import RightRow from './Row'
import {useClipBarDrag} from './useClipBarDrag'

const POPOVER_MARGIN = 5

type RowProps = {
  leaf: SequenceEditorTree_SequenceClip
  layoutP: Pointer<SequenceEditorPanelLayout>
}

/** An animation clip on the timeline. */
const SequenceClipRow: React.FC<RowProps> = ({leaf, layoutP}) => (
  <RightRow
    layoutP={layoutP}
    leaf={leaf}
    isCollapsed={false}
    node={<SequenceClipBar leaf={leaf} layoutP={layoutP} />}
  />
)

const SequenceClipBar: React.FC<RowProps> = ({leaf, layoutP}) => {
  const {sheetObject, clip, displayLabel} = leaf
  const {trackId, trackVariant, clip: track} = clip

  const {isSelected, isPageMode, problem} = usePrism(
    () => ({
      isSelected: isSheetObjectSequencerSelected(
        sheetObject,
        getDopeSheetSelectionFromLayoutP(layoutP),
      ),
      isPageMode: isSheetInPageMode(sheetObject.sheet),
      problem: getClipProblem(sheetObject, clip),
    }),
    [sheetObject, clip, layoutP],
  )
  const scaledSpace = usePrism(
    () => ({
      fromUnitSpace: val(layoutP.scaledSpace.fromUnitSpace),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
    }),
    [layoutP],
  )
  const snapping = useVal(snapPositionsStateD)
  const snapPositions =
    snapping.mode === 'snapToAll'
      ? clipEdgeTimes(track)
      : snapping.mode === 'snapToSome'
        ? (snapping.positions[sheetObject.address.objectKey]?.[trackId] ?? [])
        : []

  const [barRef, bar] = useRefAndState<HTMLDivElement | null>(null)
  const [startHandleRef, startHandle] = useRefAndState<HTMLDivElement | null>(
    null,
  )
  const [endHandleRef, endHandle] = useRefAndState<HTMLDivElement | null>(null)

  const address = addressOfClip(sheetObject, clip)
  useClipBarDrag(
    {
      debugName: 'sequenceClip',
      sheetObject,
      trackId,
      sequenceVariant: trackVariant,
      layoutP,
      clip: track,
      readCycleDuration: () => track.cycleDuration,
      setTiming: (api, change) => editClip(api, address, change),
      // The ends of a looping clip add and remove cycles. Its popover trims it.
      trim: track.cycleDuration
        ? undefined
        : (api, edge, position, clipAtStart) =>
            editClip(
              api,
              address,
              trimClip(
                clipAtStart,
                sequenceClipRange(
                  track,
                  readClipSourceTracks(
                    sheetObject.template.project,
                    track.source,
                  ),
                ),
                edge,
                clampSequenceEditorPosition(position, sheetObject.sheet),
              ),
            ),
    },
    {bar, startHandle, endHandle},
  )

  const popover = useClipPopover(sheetObject, clip, () => {
    const {screenX, width} = val(layoutP.rightDims)
    return {
      minX: screenX + POPOVER_MARGIN,
      maxX: screenX + width - POPOVER_MARGIN,
    }
  })
  // "Edit clip" opens the popover where the bar was right-clicked.
  const menuPoint = useRef({clientX: 0, clientY: 0})
  const [contextMenu] = useContextMenu(bar, {
    displayName: 'Animation clip',
    menuItems: [
      {
        type: 'normal',
        label: 'Edit clip',
        callback: () => {
          if (bar) popover.open(menuPoint.current, bar)
        },
      },
      {
        type: 'normal',
        label: 'Open source',
        callback: () => openClipSource(sheetObject, track.source),
      },
      {
        type: 'normal',
        label: 'Remove clip',
        callback: () => removeClip(sheetObject, clip),
      },
    ],
  })

  const {leftPx, widthPx} = gsapClipBarLayoutInScaledSpace(track, scaledSpace)
  const length = `${track.duration.toFixed(2)}${isPageMode ? '%' : 's'}`

  return (
    <SequencerClipBarTrackContainer>
      {snapPositions.map((position) => (
        <KeyframeSnapTarget
          key={position}
          layoutP={layoutP}
          leaf={leaf}
          position={position}
        />
      ))}
      {contextMenu}
      {popover.node}
      <Tooltip
        content={problem ?? `${displayLabel}. Double-click to open the source.`}
      >
        <SequencerClipBar
          ref={barRef}
          style={{left: leftPx, width: widthPx}}
          $colorScheme="sequenceClip"
          $selected={isSelected}
          $broken={problem !== undefined}
          data-testid="sequence-clip"
          onDoubleClick={() => openClipSource(sheetObject, track.source)}
          // Capture: the menu stops the event at the bar.
          onContextMenuCapture={({clientX, clientY}) => {
            menuPoint.current = {clientX, clientY}
          }}
        >
          <SequencerClipBarRepeatMarks
            positions={gsapClipRepeatMarks(track, scaledSpace.fromUnitSpace)}
          />
          <SequencerClipBarLabel
            hint={track.mode === 'add' ? `${length} · adds` : length}
          >
            {displayLabel}
          </SequencerClipBarLabel>
          <SequencerClipBarEdgeHandle ref={startHandleRef} $side="left" />
          <SequencerClipBarEdgeHandle ref={endHandleRef} $side="right" />
        </SequencerClipBar>
      </Tooltip>
    </SequencerClipBarTrackContainer>
  )
}

export default SequenceClipRow
