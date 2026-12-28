import type {Pointer} from '@unseenco/backstage/dataverse'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {
  sequenceClipRange,
  sequenceClipSourceExtent,
  sequenceClipTrim,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {SequenceClipRange} from '@unseenco/backstage-shared/sequence/sequenceClips'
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
import {
  getClipTimeMap,
  toggleOpenClip,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {
  ClipTimeContext,
  clipTimeAttrs,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/clipTime'
import {valToAtom} from '@unseenco/backstage-shared/utils/valToAtom'
import {useClipPopover} from '@unseenco/backstage/studio/sequenceClips/ClipPopover'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import React, {useMemo, useRef} from 'react'
import {gsapClipBarLayoutInScaledSpace} from './GsapClipTrack/gsapClipBarLayout'
import {gsapClipRepeatMarks} from './GsapClipTrack/gsapClipCycles'
import KeyframeSnapTarget, {
  clipEdgeTimes,
  snapPositionsStateD,
} from './KeyframeSnapTarget'
import {
  SequencerClipBar,
  SequencerClipBarEdgeHandle,
  SequencerClipBarGhost,
  SequencerClipBarLabel,
  SequencerClipBarRepeatMarks,
  SequencerClipBarTrackContainer,
} from './keyframeRowUI/sequencerClipBar'
import {pathRefOfClip} from '@unseenco/backstage/studio/paths/pathLane'
import PathLaneRow from '@unseenco/backstage/studio/paths/PathLanes'
import {usePathSettingsPopover} from '@unseenco/backstage/studio/paths/usePathSettingsPopover'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
import {decideRowByPropType} from './PropWithChildrenRow'
import RightRow from './Row'
import styles from './Track.module.css'
import {useClipBarDrag} from './useClipBarDrag'

const POPOVER_MARGIN = 5

const formatRange = ({from, to}: SequenceClipRange) =>
  `${from.toFixed(2)}–${to.toFixed(2)}`

type RowProps = {
  leaf: SequenceEditorTree_SequenceClip
  layoutP: Pointer<SequenceEditorPanelLayout>
}

/** An animation clip on the timeline, and what it plays when it is unfolded. */
const SequenceClipRow: React.FC<RowProps> = ({leaf, layoutP}) => (
  <RightRow
    layoutP={layoutP}
    leaf={leaf}
    isCollapsed={leaf.isCollapsed}
    node={<SequenceClipBar leaf={leaf} layoutP={layoutP} />}
  >
    {leaf.children.length > 0 &&
      (leaf.clip.clip.source.pathProp
        ? leaf.children.map(
            (child) =>
              child.type === 'pathLane' &&
              virtualRow(child.lane, child, () => (
                <PathLaneRow leaf={child} layoutP={layoutP} />
              )),
          )
        : [<SourceRows key="source" leaf={leaf} layoutP={layoutP} />])}
  </RightRow>
)

/**
 * The keyframes of a clip's source, at the times the clip plays them. The rows
 * are the ones the source has on its own sheet: they get a layout whose sheet is
 * the source's, and whose scale is the clip's.
 */
const SourceRows: React.FC<RowProps> = ({leaf, layoutP}) => {
  const {sheetObject, clip, children} = leaf
  const {sheet} = children[0].sheetObject
  // Never set: the marquee selects keyframes of the sequencer's own sheet
  const selectionAtom = useMemo(
    (): SequenceEditorPanelLayout['selectionAtom'] => new Atom({}),
    [],
  )
  const {offset, speed, range} = usePrism(() => {
    const tracks = readClipSourceTracks(
      sheetObject.template.project,
      clip.clip.source,
    )
    return {
      ...getClipTimeMap(sheetObject, clip),
      range: sequenceClipRange(clip.clip, tracks),
    }
  }, [sheetObject, clip])
  const clipTime = useMemo(() => ({offset, speed}), [offset, speed])

  const sourceLayoutP = usePrism(() => {
    const layout = val(layoutP)
    const {scaledSpace: host} = layout
    const scaledSpace = prism.memo(
      'scaledSpace',
      (): SequenceEditorPanelLayout['scaledSpace'] => ({
        ...host,
        leftPadding: host.leftPadding + host.fromUnitSpace(offset),
        fromUnitSpace: (u) => host.fromUnitSpace(u / speed),
        toUnitSpace: (s) => host.toUnitSpace(s) * speed,
      }),
      [host, offset, speed],
    )
    return valToAtom<SequenceEditorPanelLayout>('layout', {
      ...layout,
      sheet,
      scaledSpace,
      selectionAtom,
    }).pointer
  }, [layoutP, sheet, selectionAtom, offset, speed])
  const {leftPadding, fromUnitSpace} = useVal(sourceLayoutP.scaledSpace)

  return (
    <ClipTimeContext.Provider value={clipTime}>
      <li
        className={styles.row}
        {...clipTimeAttrs(clipTime)}
        style={
          {
            '--unitSpaceToScaledSpaceMultiplier': fromUnitSpace(1),
            '--scaledSpaceLeftPadding': leftPadding + 'px',
          } as React.CSSProperties
        }
      >
        <div
          className={styles.playedRange}
          style={{
            left: leftPadding + fromUnitSpace(range.from),
            width: fromUnitSpace(range.to - range.from),
          }}
        />
        <ul className={styles.list}>
          {children.map((child) =>
            child.type === 'pathLane'
              ? null
              : decideRowByPropType(child, sourceLayoutP),
          )}
        </ul>
      </li>
    </ClipTimeContext.Provider>
  )
}

const SequenceClipBar: React.FC<RowProps> = ({leaf, layoutP}) => {
  const {sheetObject, clip, displayLabel} = leaf
  const {trackId, trackVariant, clip: track} = clip
  const what = track.source.pathProp ? 'path' : 'keyframes'

  const {isSelected, isPageMode, problem, range, extent} = usePrism(() => {
    const tracks = readClipSourceTracks(
      sheetObject.template.project,
      track.source,
    )
    return {
      range: sequenceClipRange(track, tracks),
      extent: sequenceClipSourceExtent(tracks, track.source),
      isSelected: isSheetObjectSequencerSelected(
        sheetObject,
        getDopeSheetSelectionFromLayoutP(layoutP),
      ),
      isPageMode: isSheetInPageMode(sheetObject.sheet),
      problem: getClipProblem(sheetObject, clip),
    }
  }, [sheetObject, clip, layoutP])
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
      // The ends of a looping clip add and remove cycles, and those of a path make
      // it slower or faster. Their popover trims them.
      trim:
        track.cycleDuration || track.source.pathProp
          ? undefined
          : (api, edge, position, clipAtStart) =>
              editClip(
                api,
                address,
                trimClip(
                  clipAtStart,
                  range,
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
  const pathRef = usePrism(
    () => pathRefOfClip(sheetObject, track.source),
    [sheetObject, track.source],
  )
  const pathSettings = usePathSettingsPopover(pathRef)
  // These open a popover where the bar was right-clicked.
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
      ...(pathRef
        ? [
            {
              type: 'normal' as const,
              label: 'Path settings',
              callback: () => {
                if (bar) pathSettings.open(menuPoint.current, bar)
              },
            },
          ]
        : []),
      ...(leaf.canUnfold
        ? [
            {
              type: 'normal' as const,
              label: leaf.isCollapsed ? `Edit ${what} here` : `Fold ${what}`,
              callback: () => toggleOpenClip(sheetObject, clip),
            },
          ]
        : []),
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
  const trim = sequenceClipTrim(track, range, extent)
  const isTrimmed = !problem && (trim.before > 0 || trim.after > 0)
  const trimmedPx = {
    left: scaledSpace.fromUnitSpace(trim.before),
    right: scaledSpace.fromUnitSpace(trim.after),
  }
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
      {pathSettings.node}
      {isTrimmed && trim.before > 0 && (
        <SequencerClipBarGhost
          side="left"
          left={leftPx - trimmedPx.left}
          width={trimmedPx.left}
        />
      )}
      {isTrimmed && trim.after > 0 && (
        <SequencerClipBarGhost
          side="right"
          left={leftPx + widthPx}
          width={trimmedPx.right}
        />
      )}
      <Tooltip
        content={
          problem ??
          `${displayLabel}. ${
            isTrimmed
              ? `Trimmed: plays ${formatRange(range)} of ${formatRange(extent)}. `
              : ''
          }Double-click to ${
            !leaf.canUnfold
              ? 'open the source'
              : leaf.isCollapsed
                ? `edit its ${what} here`
                : `fold its ${what}`
          }.`
        }
      >
        <SequencerClipBar
          ref={barRef}
          style={{left: leftPx, width: widthPx}}
          $colorScheme="sequenceClip"
          $selected={isSelected}
          $broken={problem !== undefined}
          data-testid="sequence-clip"
          onDoubleClick={() =>
            leaf.canUnfold
              ? toggleOpenClip(sheetObject, clip)
              : openClipSource(sheetObject, track.source)
          }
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
