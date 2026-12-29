import {shortcutLabel} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import React, {useCallback, useLayoutEffect, useRef} from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import getStudio from '@unseenco/backstage/studio/getStudio'
import PanelDragZone, {
  PaneGrip,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import CombinePanesButton from '@unseenco/backstage/studio/panels/BasePanel/CombinePanesButton'
import CrumbChevron from '@unseenco/backstage/studio/uiComponents/icons/CrumbChevron'
import Play from '@unseenco/backstage/studio/uiComponents/icons/Play'
import Pause from '@unseenco/backstage/studio/uiComponents/icons/Pause'
import JumpToStart from '@unseenco/backstage/studio/uiComponents/icons/JumpToStart'
import JumpToEnd from '@unseenco/backstage/studio/uiComponents/icons/JumpToEnd'
import StepPrev from '@unseenco/backstage/studio/uiComponents/icons/StepPrev'
import StepNext from '@unseenco/backstage/studio/uiComponents/icons/StepNext'
import Loop from '@unseenco/backstage/studio/uiComponents/icons/Loop'
import GraphCurve from '@unseenco/backstage/studio/uiComponents/icons/GraphCurve'
import {includeLockFrameStampAttrs} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import styles from './PlaybackControls.module.css'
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
import SubUnitsEditor from './SubUnitsEditor'

export {transportStripHeight}

function stopPanelDrag(event: React.MouseEvent) {
  event.stopPropagation()
}

const CloseIcon: React.FC = () => (
  <svg
    width={14}
    height={14}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M4 4l8 8" />
    <path d="M12 4l-8 8" />
  </svg>
)

const BarButton: React.FC<{
  title: string
  shortcut?: string
  onClick: () => void
  selected?: boolean
  disabled?: boolean
  variant?: 'default' | 'play'
  children: React.ReactNode
}> = ({title, shortcut, onClick, selected, disabled, variant, children}) => {
  return (
    <Tooltip content={title} shortcut={shortcut}>
      <IconButton
        label={title}
        size="sm"
        variant={variant}
        selected={selected}
        disabled={disabled}
        onClick={disabled ? undefined : onClick}
        onMouseDown={stopPanelDrag}
      >
        {children}
      </IconButton>
    </Tooltip>
  )
}

function closeSequenceEditor() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinSequenceEditor(false)
  })
}

/**
 * The sequencer's bar: the sheet's crumbs, the transport with the playhead's
 * time, and zoom, the graph editor and close. Floating, it also drags the
 * panel.
 */
const PlaybackControls: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  docked?: boolean
}> = ({layoutP, docked = false}) => {
  const leftWidth = usePrism(() => val(layoutP.leftDims.width), [layoutP])
  const barProps = {
    className: styles.bar,
    style: {
      height: transportStripHeight,
      '--left-w': `${leftWidth}px`,
    } as React.CSSProperties,
    'data-floating': docked ? undefined : '',
    ...includeLockFrameStampAttrs('hide'),
  }
  const content = (
    <>
      <Crumbs layoutP={layoutP} grip={!docked} />
      <Transport layoutP={layoutP} />
      <Tools layoutP={layoutP} />
    </>
  )
  return docked ? (
    <div {...barProps}>{content}</div>
  ) : (
    <PanelDragZone {...barProps}>{content}</PanelDragZone>
  )
}

const Crumbs: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  /** Floating, a grip leads the crumbs (`.sq-fbar .fp-t`). */
  grip: boolean
}> = ({layoutP, grip}) => {
  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    const activeVariant = getStudioActiveSequenceVariant(sheet.address)
    return (
      <div className={styles.title} data-grip={grip ? '' : undefined}>
        {grip && <PaneGrip />}
        <span className={styles.titlePiece}>{sheet.address.sheetId}</span>
        <CrumbChevron className={styles.titleChev} />
        <span className={styles.titlePiece}>{activeVariant}</span>
        <CrumbChevron className={styles.titleChev} />
        <b>Sequence</b>
      </div>
    )
  }, [layoutP, grip])
}

const Transport: React.FC<{layoutP: Pointer<SequenceEditorPanelLayout>}> = ({
  layoutP,
}) => {
  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    const sequence = getStudioSequence(sheet)
    const pageMode = isSheetInPageMode(sheet)
    const playing = val(sequence.pointer.playing)
    const looping = getSequenceLooping(sequence)

    return (
      <div className={styles.transport} onMouseDown={stopPanelDrag}>
        <BarButton
          title="Jump to start"
          shortcut={pageMode ? undefined : shortcutLabel('jumpToStart')}
          onClick={() => jumpToStart(sequence)}
        >
          <JumpToStart />
        </BarButton>
        <BarButton
          title="Previous frame"
          shortcut={pageMode ? undefined : shortcutLabel('prevFrame')}
          onClick={() => stepFrame(sequence, -1)}
        >
          <StepPrev />
        </BarButton>
        <BarButton
          title={
            pageMode
              ? 'Playback disabled in page mode (use scroll or scrub)'
              : playing
                ? 'Pause'
                : 'Play'
          }
          shortcut={pageMode ? undefined : shortcutLabel('playPause')}
          variant="play"
          disabled={pageMode}
          onClick={() => toggleSequencePlayback(sequence)}
        >
          {playing ? <Pause /> : <Play />}
        </BarButton>
        <BarButton
          title="Next frame"
          shortcut={pageMode ? undefined : shortcutLabel('nextFrame')}
          onClick={() => stepFrame(sequence, 1)}
        >
          <StepNext />
        </BarButton>
        <BarButton
          title="Jump to end"
          shortcut={pageMode ? undefined : shortcutLabel('jumpToEnd')}
          onClick={() => jumpToEnd(sequence)}
        >
          <JumpToEnd />
        </BarButton>
        <BarButton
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
        </BarButton>
        <Timecode layoutP={layoutP} />
        <SubUnitsEditor layoutP={layoutP} />
      </div>
    )
  }, [layoutP])
}

/**
 * The playhead's time. It changes on every frame of playback, so it is
 * written to its text node directly instead of through React.
 */
const Timecode: React.FC<{layoutP: Pointer<SequenceEditorPanelLayout>}> = ({
  layoutP,
}) => {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const text = document.createTextNode('')
    node.replaceChildren(text)
    return prism(() => {
      const sequence = getStudioSequence(val(layoutP.sheet))
      const position = sequence.positionPrism.getValue()
      return sequence.positionFormatter.formatForPlayhead(
        sequence.closestGridPosition(position),
      )
    }).onChange(
      getStudio().ticker,
      (label) => {
        if (text.data !== label) text.data = label
      },
      true,
    )
  }, [layoutP])

  return (
    <span
      ref={ref}
      className={styles.tc}
      role="timer"
      aria-label="Playhead position"
      data-testid="PlaybackControls-timecode"
    />
  )
}

const Tools: React.FC<{layoutP: Pointer<SequenceEditorPanelLayout>}> = ({
  layoutP,
}) => {
  const toggleGraphEditor = useCallback(() => {
    const isOpen = val(layoutP.graphEditorDims.isOpen)
    getStudio().transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.sequenceEditor.graphEditor.setIsOpen({
        isOpen: !isOpen,
      })
    })
  }, [layoutP])

  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    const sequence = getStudioSequence(sheet)
    const pageMode = isSheetInPageMode(sheet)
    const clippedSpaceRange = val(layoutP.clippedSpace.range)
    const setClippedSpaceRange = val(layoutP.clippedSpace.setRange)
    const zoom = zoomLevelFromRange(
      clippedSpaceRange,
      sequence.length,
      sequence.subUnitsPerUnit,
      {pageMode},
    )
    const graphEditorAvailable = val(layoutP.graphEditorDims.isAvailable)
    const graphEditorOpen = val(layoutP.graphEditorDims.isOpen)

    return (
      <div className={styles.tools} onMouseDown={stopPanelDrag}>
        <Tooltip content="Zoom">
          <input
            className={styles.zoom}
            style={{'--fill': `${zoom * 100}%`} as React.CSSProperties}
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
        {graphEditorAvailable && (
          <BarButton
            title="Graph editor"
            selected={graphEditorOpen}
            onClick={toggleGraphEditor}
          >
            <GraphCurve />
          </BarButton>
        )}
        <CombinePanesButton />
        <BarButton title="Close sequencer" onClick={closeSequenceEditor}>
          <CloseIcon />
        </BarButton>
      </div>
    )
  }, [layoutP, toggleGraphEditor])
}

export default PlaybackControls
