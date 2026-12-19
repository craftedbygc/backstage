import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import styled, {css} from 'styled-components'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import getStudio from '@unseenco/backstage/studio/getStudio'
import PanelDragZone from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import Play from '@unseenco/backstage/studio/uiComponents/icons/Play'
import Pause from '@unseenco/backstage/studio/uiComponents/icons/Pause'
import JumpToStart from '@unseenco/backstage/studio/uiComponents/icons/JumpToStart'
import JumpToEnd from '@unseenco/backstage/studio/uiComponents/icons/JumpToEnd'
import StepPrev from '@unseenco/backstage/studio/uiComponents/icons/StepPrev'
import StepNext from '@unseenco/backstage/studio/uiComponents/icons/StepNext'
import Loop from '@unseenco/backstage/studio/uiComponents/icons/Loop'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import {
  getSequenceLooping,
  jumpToEnd,
  jumpToStart,
  setSequenceLooping,
  stepFrame,
  toggleSequencePlayback,
} from './sequencePlayback'
import {rangeFromZoomLevel, zoomLevelFromRange} from './sequenceZoom'
import {transportStripHeight} from './constants'

export {transportStripHeight}

const stripStyles = css`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: ${transportStripHeight}px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  z-index: 2;
  background-color: #25272b;
  border-bottom: 1px solid rgb(0 0 0 / 13%);
  ${pointerEventsAutoInNormalMode};
`

const Strip = styled.div`
  ${stripStyles}
`

const StripDrag = styled(PanelDragZone)`
  ${stripStyles}
`

const CloseSlot = styled.div`
  position: absolute;
  left: 6px;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  cursor: default;
`

const ZoomSlot = styled.div`
  position: absolute;
  right: 10px;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  width: 110px;
  cursor: default;
`

function stopPanelDrag(event: React.MouseEvent) {
  event.stopPropagation()
}

const ZoomSlider = styled.input`
  ${pointerEventsAutoInNormalMode};
  width: 100%;
  height: 14px;
  margin: 0;
  padding: 0;
  cursor: pointer;
  background: transparent;
  outline: none;
  -webkit-appearance: none;
  appearance: none;

  &::-webkit-slider-runnable-track {
    height: 3px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.12);
  }

  &::-moz-range-track {
    height: 3px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.12);
    border: none;
  }

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 10px;
    height: 10px;
    margin-top: -3.5px;
    border-radius: 50%;
    border: none;
    background: #a8a8a9;
  }

  &::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: none;
    background: #a8a8a9;
  }

  &:hover::-webkit-slider-thumb,
  &:active::-webkit-slider-thumb {
    background: #d0d0d0;
  }

  &:hover::-moz-range-thumb,
  &:active::-moz-range-thumb {
    background: #d0d0d0;
  }
`

const TransportButton = styled.button`
  ${pointerEventsAutoInNormalMode};
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  outline: none;
  border: none;
  border-radius: var(--studio-legacy-radius);
  color: #a8a8a9;
  background: transparent;
  cursor: pointer;

  svg {
    display: block;
    width: 14px;
    height: 14px;
    pointer-events: none;
  }

  &:hover {
    background: rgba(59, 63, 69, 0.8);
    color: #d0d0d0;
  }

  &:active {
    background: rgba(82, 88, 96, 0.8);
  }

  &.selected {
    color: rgba(255, 255, 255, 0.85);
    background: var(--studio-accent-70);

    &:hover {
      background: var(--studio-accent-85);
    }

    &:active {
      background: var(--studio-accent-95);
    }
  }
`

const IconButton: React.FC<{
  title: string
  onClick: () => void
  selected?: boolean
  disabled?: boolean
  children: React.ReactNode
}> = ({title, onClick, selected, disabled, children}) => {
  return (
    <Tooltip content={title}>
      <TransportButton
        type="button"
        aria-label={title}
        className={selected ? 'selected' : undefined}
        disabled={disabled}
        onClick={disabled ? undefined : onClick}
        onMouseDown={stopPanelDrag}
        style={disabled ? {opacity: 0.35, cursor: 'not-allowed'} : undefined}
      >
        {children}
      </TransportButton>
    </Tooltip>
  )
}

function closeSequenceEditor() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinSequenceEditor(false)
  })
}

const PlaybackControls: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  docked?: boolean
}> = ({layoutP, docked = false}) => {
  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    const sequence = getStudioSequence(sheet)
    const pageMode = isSheetInPageMode(sheet)
    const playing = val(sequence.pointer.playing)
    const looping = getSequenceLooping(sequence)
    const clippedSpaceRange = val(layoutP.clippedSpace.range)
    const setClippedSpaceRange = val(layoutP.clippedSpace.setRange)
    const zoom = zoomLevelFromRange(
      clippedSpaceRange,
      sequence.length,
      sequence.subUnitsPerUnit,
      {pageMode},
    )

    const StripComponent = docked ? Strip : StripDrag

    return (
      <StripComponent>
        <CloseSlot onMouseDown={stopPanelDrag}>
          <IconButton title="Close Timeline" onClick={closeSequenceEditor}>
            <Close />
          </IconButton>
        </CloseSlot>
        <IconButton title="Jump to start" onClick={() => jumpToStart(sequence)}>
          <JumpToStart />
        </IconButton>
        <IconButton
          title="Previous frame"
          onClick={() => stepFrame(sequence, -1)}
        >
          <StepPrev />
        </IconButton>
        <IconButton
          title={
            pageMode
              ? 'Playback disabled in page mode (use scroll or scrub)'
              : playing
              ? 'Pause'
              : 'Play'
          }
          disabled={pageMode}
          onClick={() => toggleSequencePlayback(sequence)}
        >
          {playing ? <Pause /> : <Play />}
        </IconButton>
        <IconButton title="Next frame" onClick={() => stepFrame(sequence, 1)}>
          <StepNext />
        </IconButton>
        <IconButton title="Jump to end" onClick={() => jumpToEnd(sequence)}>
          <JumpToEnd />
        </IconButton>
        <IconButton
          title={
            pageMode
              ? 'Loop disabled in page mode'
              : looping
              ? 'Disable loop'
              : 'Enable loop'
          }
          disabled={pageMode}
          selected={looping}
          onClick={() =>
            setSequenceLooping(
              {
                projectId: sheet.address.projectId,
                sheetId: sheet.address.sheetId,
              },
              !looping,
            )
          }
        >
          <Loop />
        </IconButton>
        <ZoomSlot onMouseDown={stopPanelDrag}>
          <Tooltip content="Zoom">
            <ZoomSlider
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={zoom}
              aria-label="Zoom"
              onChange={(e) => {
                setClippedSpaceRange(
                  rangeFromZoomLevel(
                    Number(e.target.value),
                    val(layoutP.clippedSpace.range),
                    sequence.length,
                    sequence.subUnitsPerUnit,
                    {pageMode},
                  ),
                )
              }}
            />
          </Tooltip>
        </ZoomSlot>
      </StripComponent>
    )
  }, [layoutP, docked])
}

export default PlaybackControls
