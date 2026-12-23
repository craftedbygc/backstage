import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_GsapClipTrack} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {usePrism, useVal} from '@unseenco/backstage/react'
import KeyframeSnapTarget, {
  clipEdgeTimes,
  snapPositionsStateD,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import {
  getDopeSheetSelectionFromLayoutP,
  isSheetObjectSequencerSelected,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'
import {
  layoutGsapClipLabels,
  readGsapClipLabels,
} from '@unseenco/backstage/studio/gsap/gsapClipLabels'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
import {uniq} from 'lodash-es'
import React, {useRef, useState} from 'react'
import RightRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Row'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {ANIMATION_LIBRARY_DISPLAY_NAMES} from '@unseenco/backstage-shared/animationLibraries/libraryNames'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import {applyGsapClipTrackToAnimation} from '@unseenco/backstage/studio/gsap/applyGsapClipTrackToAnimation'
import {useGsapClipEasingPopover} from '@unseenco/backstage/studio/gsap/useGsapClipEasingPopover'
import {previewGsapClipsAtCurrentPlayhead} from '@unseenco/backstage/studio/gsap/previewGsapClipsAtPlayhead'
import {gsapClipBarLayoutInScaledSpace} from './gsapClipBarLayout'
import {gsapClipCycleWhenResized, gsapClipRepeatMarks} from './gsapClipCycles'
import GsapChildClipTrackRow from './GsapChildClipTrackRow'
import GsapPartTrackRow from './GsapPartTrackRow'
import {getAnimationEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {
  gsapClipTimingDeviatesFromBaseline,
  resolveGsapClipBaselineTiming,
} from '@unseenco/backstage-shared/gsap/gsapClipBaseline'
import {useClipBarDrag} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/useClipBarDrag'
import {
  SequencerClipBar,
  SequencerClipBarEaseMark,
  SequencerClipBarEdgeHandle,
  SequencerClipBarLabel,
  SequencerClipBarLabelMark,
  SequencerClipBarRepeatMarks,
  SequencerClipBarTrackContainer,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/sequencerClipBar'

const EASING_POPOVER_MARGIN = 5

/** Roughly, and rather too far: past the name, the length and the easing mark. */
const estimateClipNameEnd = (text: string) => text.length * 7 + 48

export const GsapClipTrackBarForTreeLeaf: React.FC<{
  leaf: SequenceEditorTree_GsapClipTrack
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  return usePrism(() => {
    const sheetState = val(
      getStudio()!.atomP.historic.coreByProject[
        leaf.sheetObject.address.projectId
      ].sheetsById[leaf.sheetObject.address.sheetId],
    )
    const activeVariant = getStudioActiveSequenceVariant(
      leaf.sheetObject.sheet.address,
    )
    const trackVariant =
      leaf.sheetObject.template.getSequenceVariantOwningTrack(
        leaf.trackId,
        activeVariant,
      ) ?? activeVariant
    const trackData = getSequenceStateFromSheet(sheetState, trackVariant)
      ?.tracksByObject[leaf.sheetObject.address.objectKey]?.trackData[
      leaf.trackId
    ]

    if (!trackData || trackData.type !== 'GsapClipTrack') {
      return <div />
    }

    return (
      <GsapClipTrackBar
        leaf={leaf}
        layoutP={layoutP}
        trackData={trackData}
        sequenceVariant={trackVariant}
        displayLabel={leaf.displayLabel}
      />
    )
  }, [leaf, layoutP])
}

const GsapClipTrackRow: React.FC<{
  leaf: SequenceEditorTree_GsapClipTrack
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  return usePrism(() => {
    const activeVariant = getStudioActiveSequenceVariant(
      leaf.sheetObject.sheet.address,
    )
    const trackVariant =
      leaf.sheetObject.template.getSequenceVariantOwningTrack(
        leaf.trackId,
        activeVariant,
      ) ?? activeVariant

    const node = <GsapClipTrackBarForTreeLeaf leaf={leaf} layoutP={layoutP} />

    return (
      <RightRow
        layoutP={layoutP}
        leaf={leaf}
        isCollapsed={leaf.isCollapsed}
        node={node}
      >
        {leaf.children.map((child) =>
          child.type === 'gsapPart' ? (
            virtualRow(child.partId, child, () => (
              <GsapPartTrackRow leaf={child} layoutP={layoutP} />
            ))
          ) : (
            <GsapChildClipTrackRow
              key={child.childId}
              leaf={child}
              layoutP={layoutP}
              sequenceVariant={trackVariant}
            />
          ),
        )}
      </RightRow>
    )
  }, [leaf, layoutP])
}

const GsapClipTrackBar: React.FC<{
  leaf: SequenceEditorTree_GsapClipTrack
  layoutP: Pointer<SequenceEditorPanelLayout>
  trackData: GsapClipTrack
  sequenceVariant: string
  displayLabel: string
}> = ({leaf, layoutP, trackData, sequenceVariant, displayLabel}) => {
  const isTimeline = (trackData.timelineChildren?.length ?? 0) > 0
  const isSelected = usePrism(
    () =>
      isSheetObjectSequencerSelected(
        leaf.sheetObject,
        getDopeSheetSelectionFromLayoutP(layoutP),
      ),
    [leaf.sheetObject, layoutP],
  )
  const scaledSpace = usePrism(
    () => ({
      fromUnitSpace: val(layoutP.scaledSpace.fromUnitSpace),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
    }),
    [layoutP],
  )
  const snapPositionsState = useVal(snapPositionsStateD)

  const snapPositions =
    (snapPositionsState.mode === 'snapToSome'
      ? snapPositionsState.positions[leaf.sheetObject.address.objectKey]?.[
          leaf.trackId
        ]
      : undefined) ?? []

  const snapToAllClipEdges = snapPositionsState.mode === 'snapToAll'
  const {labels, animationLabel, isPageMode} = usePrism(() => {
    val(gsapStudioRegistryRevisionPointer)
    const entry = getAnimationEntry(leaf.sheetObject, trackData.gsapAnimationId)
    return {
      labels: readGsapClipLabels(trackData, entry),
      animationLabel: entry?.label ?? displayLabel,
      isPageMode: isSheetInPageMode(leaf.sheetObject.sheet),
    }
  }, [leaf.sheetObject, trackData, displayLabel])
  const ownSnapPositions = uniq([
    ...clipEdgeTimes(trackData),
    ...labels.map(({position}) => position),
  ])
  const [isOverLabel, setIsOverLabel] = useState(false)

  const {leftPx, widthPx} = gsapClipBarLayoutInScaledSpace(
    trackData,
    scaledSpace,
  )

  const [barRef, barNode] = useRefAndState<HTMLDivElement | null>(null)
  const [startHandleRef, startHandleNode] =
    useRefAndState<HTMLDivElement | null>(null)
  const [endHandleRef, endHandleNode] = useRefAndState<HTMLDivElement | null>(
    null,
  )

  const easingPopover = useGsapClipEasingPopover(
    {
      sheetObject: leaf.sheetObject,
      trackId: leaf.trackId,
      trackData,
      sequenceVariant,
    },
    () => {
      const {screenX, width} = val(layoutP.rightDims)
      return {
        minX: screenX + EASING_POPOVER_MARGIN,
        maxX: screenX + width - EASING_POPOVER_MARGIN,
      }
    },
  )
  // The menu's easing item opens the popover where the bar was right-clicked.
  const menuPoint = useRef({clientX: 0, clientY: 0})
  const [contextMenu] = useGsapClipContextMenu(barNode, {
    leaf,
    sequenceVariant,
    openEasing: () => {
      if (barNode) easingPopover.open(menuPoint.current, barNode)
    },
  })

  const {sheetObject, trackId} = leaf
  useClipBarDrag(
    {
      debugName: 'gsapClip',
      sheetObject,
      trackId,
      sequenceVariant,
      layoutP,
      clip: trackData,
      readCycleDuration: () =>
        gsapClipCycleWhenResized(
          trackData,
          getAnimationEntry(sheetObject, trackData.gsapAnimationId),
        ),
      setTiming({stateEditors}, change) {
        stateEditors.coreByProject.historic.sheetsById.sequence.setGsapClipTrackTiming(
          {...sheetObject.address, trackId, sequenceVariant, ...change},
        )
      },
      onPreview: (timing) =>
        previewGsapClipsAtCurrentPlayhead(sheetObject, {trackId, ...timing}),
    },
    {bar: barNode, startHandle: startHandleNode, endHandle: endHandleNode},
  )

  const snapTargets = snapPositions.map((position) => (
    <KeyframeSnapTarget
      key={`gsap-snap-target-${position}`}
      layoutP={layoutP}
      leaf={leaf}
      position={position}
    />
  ))

  const additionalSnapTargets = !snapToAllClipEdges
    ? null
    : ownSnapPositions.map((position) => (
        <KeyframeSnapTarget
          key={`gsap-additional-snap-target-${position}`}
          layoutP={layoutP}
          leaf={leaf}
          position={position}
        />
      ))

  const lengthText = `${trackData.duration.toFixed(2)}${isPageMode ? '%' : 's'}`

  return (
    <SequencerClipBarTrackContainer>
      {snapTargets}
      {additionalSnapTargets}
      {contextMenu}
      {easingPopover.node}
      <Tooltip
        content={trackData.ease ? `${animationLabel} (eased)` : animationLabel}
        disabled={isOverLabel}
      >
        <SequencerClipBar
          ref={barRef}
          style={{left: leftPx, width: widthPx}}
          $colorScheme={isTimeline ? 'gsapTimeline' : 'gsap'}
          $selected={isSelected}
          // Capture: the menu stops the event at the bar.
          onContextMenuCapture={({clientX, clientY}) => {
            menuPoint.current = {clientX, clientY}
          }}
        >
          <SequencerClipBarRepeatMarks
            positions={gsapClipRepeatMarks(
              trackData,
              scaledSpace.fromUnitSpace,
            )}
          />
          <SequencerClipBarLabel hint={lengthText}>
            {displayLabel}
          </SequencerClipBarLabel>
          {trackData.ease && <SequencerClipBarEaseMark ease={trackData.ease} />}
          {layoutGsapClipLabels(
            labels,
            trackData,
            scaledSpace.fromUnitSpace,
            estimateClipNameEnd(`${displayLabel}${lengthText}`),
          ).map((mark) => (
            <SequencerClipBarLabelMark
              key={mark.names[0]}
              {...mark}
              onHoverChange={setIsOverLabel}
            />
          ))}
          <SequencerClipBarEdgeHandle ref={startHandleRef} $side="left" />
          <SequencerClipBarEdgeHandle ref={endHandleRef} $side="right" />
        </SequencerClipBar>
      </Tooltip>
    </SequencerClipBarTrackContainer>
  )
}

function useGsapClipContextMenu(
  node: HTMLDivElement | null,
  opts: {
    leaf: SequenceEditorTree_GsapClipTrack
    sequenceVariant: string
    openEasing: () => void
  },
) {
  return useContextMenu(node, {
    displayName: `${ANIMATION_LIBRARY_DISPLAY_NAMES[opts.leaf.trackData.library ?? 'gsap']} clip`,
    menuItems: (): IContextMenuItem[] => {
      const sheetState = val(
        getStudio()!.atomP.historic.coreByProject[
          opts.leaf.sheetObject.address.projectId
        ].sheetsById[opts.leaf.sheetObject.address.sheetId],
      )
      const track = getSequenceStateFromSheet(sheetState, opts.sequenceVariant)
        ?.tracksByObject[opts.leaf.sheetObject.address.objectKey]?.trackData[
        opts.leaf.trackId
      ]
      const items: IContextMenuItem[] = []
      if (track?.type === 'GsapClipTrack') {
        items.push({
          type: 'normal',
          label: 'Edit easing',
          callback: opts.openEasing,
        })
        const entry = getAnimationEntry(
          opts.leaf.sheetObject,
          track.gsapAnimationId,
        )
        const baseline = resolveGsapClipBaselineTiming(track, entry)
        if (baseline && gsapClipTimingDeviatesFromBaseline(track, baseline)) {
          items.push({
            type: 'normal',
            label: 'Reset to original state',
            callback: () => {
              const address = {
                ...opts.leaf.sheetObject.address,
                trackId: opts.leaf.trackId,
                sequenceVariant: opts.sequenceVariant,
              }
              let didReset = false
              getStudio().transaction(({stateEditors}) => {
                didReset =
                  stateEditors.coreByProject.historic.sheetsById.sequence.resetGsapClipTrackToOriginal(
                    address,
                  )
              })
              if (!didReset) return
              const sheetStateAfter = val(
                getStudio()!.atomP.historic.coreByProject[
                  opts.leaf.sheetObject.address.projectId
                ].sheetsById[opts.leaf.sheetObject.address.sheetId],
              )
              const trackAfter = getSequenceStateFromSheet(
                sheetStateAfter,
                opts.sequenceVariant,
              )?.tracksByObject[opts.leaf.sheetObject.address.objectKey]
                ?.trackData[opts.leaf.trackId]
              if (trackAfter && trackAfter.type === 'GsapClipTrack') {
                applyGsapClipTrackToAnimation(opts.leaf.sheetObject, trackAfter)
              }
              previewGsapClipsAtCurrentPlayhead(opts.leaf.sheetObject)
            },
          })
        }
      }
      items.push({
        type: 'normal',
        label: 'Remove from sequence',
        callback: () => {
          getStudio().transaction(({stateEditors}) => {
            stateEditors.coreByProject.historic.sheetsById.sequence.deleteGsapClipTrack(
              {
                ...opts.leaf.sheetObject.address,
                trackId: opts.leaf.trackId,
                sequenceVariant: opts.sequenceVariant,
              },
            )
          })
        },
      })
      return items
    },
  })
}

export default GsapClipTrackRow
