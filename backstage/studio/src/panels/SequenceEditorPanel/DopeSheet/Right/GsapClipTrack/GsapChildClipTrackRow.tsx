import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_GsapChildClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useCallback} from 'react'
import {
  SequencerClipBar,
  SequencerClipBarEdgeHandle,
  SequencerClipBarTrackContainer,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/sequencerClipBar'
import RightRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Row'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {
  DragHandlers,
  DragOpts,
} from '@unseenco/backstage/studio/uiComponents/useDrag'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {
  collectSequenceEditorSnapPositions,
  mergeKeyframeSnapPositions,
  snapToNone,
  snapToSome,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {valTracksByObjectForSheetVariant} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {previewGsapClipsAtCurrentPlayhead} from '@unseenco/backstage/studio/gsap/previewGsapClipsAtPlayhead'
import {readGsapLabelSnapPositionsForChild} from '@unseenco/backstage/studio/gsap/gsapClipLabels'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
import GsapPartTrackRow from './GsapPartTrackRow'
import {gsapClipBarLayoutInScaledSpace} from './gsapClipBarLayout'
import type {ChildTiming} from './gsapTimelineChildBarLayout'
import {
  gsapTimelineChildClipInSequenceSpace,
  moveGsapTimelineChild,
  resizeGsapTimelineChildEnd,
  resizeGsapTimelineChildStart,
} from './gsapTimelineChildBarLayout'
import {
  applyTimelineChildTimingToGsap,
  readTimelineSpanSeconds,
} from '@unseenco/backstage-shared/gsap/applyTimelineChildTiming'
import {ANIMATION_LIBRARY_DISPLAY_NAMES} from '@unseenco/backstage-shared/animationLibraries/libraryNames'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import {getAnimationEntry} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {
  gsapTimelineChildTimingDeviatesFromBaseline,
  resolveGsapClipBaselineTiming,
} from '@unseenco/backstage-shared/gsap/gsapClipBaseline'
import {gsapClipDurationsForSpan} from '@unseenco/backstage-shared/gsap/gsapClipTime'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {shouldDeferToDopeSheetMarqueeSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/shouldDeferToDopeSheetMarqueeSelection'

const GsapChildClipTrackRow: React.FC<{
  leaf: SequenceEditorTree_GsapChildClip
  layoutP: Pointer<SequenceEditorPanelLayout>
  sequenceVariant: string
}> = ({leaf, layoutP, sequenceVariant}) => {
  return usePrism(() => {
    const node = (
      <GsapChildClipBar
        leaf={leaf}
        layoutP={layoutP}
        sequenceVariant={sequenceVariant}
      />
    )
    return (
      <RightRow
        layoutP={layoutP}
        leaf={leaf}
        isCollapsed={leaf.isCollapsed}
        node={node}
      >
        {leaf.children.map((part) =>
          virtualRow(part.partId, part, () => (
            <GsapPartTrackRow leaf={part} layoutP={layoutP} />
          )),
        )}
      </RightRow>
    )
  }, [leaf, layoutP, sequenceVariant])
}

const GsapChildClipBar: React.FC<{
  leaf: SequenceEditorTree_GsapChildClip
  layoutP: Pointer<SequenceEditorPanelLayout>
  sequenceVariant: string
}> = ({leaf, layoutP, sequenceVariant}) => {
  const parent = leaf.parentTrackData
  const timelineSpan = parent.timelineSpan ?? parent.duration
  const seqClip = gsapTimelineChildClipInSequenceSpace(
    parent,
    leaf.childData,
    timelineSpan,
  )

  const scaledSpace = usePrism(
    () => ({
      fromUnitSpace: val(layoutP.scaledSpace.fromUnitSpace),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
    }),
    [layoutP],
  )

  const {leftPx, widthPx} = gsapClipBarLayoutInScaledSpace(seqClip, scaledSpace)

  const [barRef, barNode] = useRefAndState<HTMLDivElement | null>(null)
  const [startHandleRef, startHandleNode] =
    useRefAndState<HTMLDivElement | null>(null)
  const [endHandleRef, endHandleNode] = useRefAndState<HTMLDivElement | null>(
    null,
  )

  const [contextMenu] = useGsapChildClipContextMenu(barNode, {
    leaf,
    sequenceVariant,
  })

  const beginSnapTargets = useCallback(() => {
    const sheetStatePointer =
      getStudio()!.atomP.historic.coreByProject[
        leaf.sheetObject.address.projectId
      ].sheetsById[leaf.sheetObject.address.sheetId]
    const tracksByObject =
      valTracksByObjectForSheetVariant(sheetStatePointer, sequenceVariant) ?? {}

    snapToSome(
      mergeKeyframeSnapPositions(
        collectSequenceEditorSnapPositions(tracksByObject, {
          sheetAddress: leaf.sheetObject.address,
          shouldIncludeKeyframe() {
            return true
          },
          shouldIncludeGsapClip(_clip, {trackId}) {
            return trackId !== leaf.parentTrackId
          },
        }),
        {
          [leaf.sheetObject.address.objectKey]: {
            [leaf.parentTrackId]: readGsapLabelSnapPositionsForChild(
              leaf.parentTrackData,
              leaf.childId,
              getAnimationEntry(leaf.sheetObject),
            ),
          },
        },
      ),
    )
  }, [leaf, sequenceVariant])

  /** What follows from the child timing now in the state: the timeline's new length, and the clip's. */
  const applyChildTimingToAnimation = useCallback(() => {
    const entry = getAnimationEntry(leaf.sheetObject)
    if (!entry?.animation) return {}
    const sheetState = val(
      getStudio()!.atomP.historic.coreByProject[
        leaf.sheetObject.address.projectId
      ].sheetsById[leaf.sheetObject.address.sheetId],
    )
    const track = getSequenceStateFromSheet(sheetState, sequenceVariant)
      ?.tracksByObject[leaf.sheetObject.address.objectKey]?.trackData[
      leaf.parentTrackId
    ]
    if (!track || track.type !== 'GsapClipTrack') return {}
    const adapter = adapterForEntry(entry)
    applyTimelineChildTimingToGsap(
      adapter,
      entry.animation,
      track.timelineChildren ?? [],
      entry.timelineChildById,
    )
    const newSpan = readTimelineSpanSeconds(
      adapter,
      entry.animation,
      track.timelineSpan ?? parent.duration,
    )
    const {duration, cycleDuration} = gsapClipDurationsForSpan(track, newSpan)
    return {
      timelineSpan: newSpan,
      parentDuration: duration,
      parentCycleDuration: cycleDuration,
    }
  }, [leaf, parent.duration, sequenceVariant])

  /** Handlers for one drag of the bar or an edge; `retime` gets the pointer's sequence position as a new child timing. */
  const startRetimeDrag = (
    retime: (dx: number, event: MouseEvent) => ChildTiming,
  ): DragHandlers => {
    selectSheetObjectInOutline(leaf.sheetObject)
    beginSnapTargets()
    const {childData} = leaf
    let temp: CommitOrDiscard | undefined
    let timing: ChildTiming = childData
    return {
      onDrag(dx, _dy, event) {
        timing = retime(dx, event)
        temp?.discard()
        temp = getStudio()!.tempTransaction(({stateEditors}) => {
          stateEditors.coreByProject.historic.sheetsById.sequence.setGsapTimelineChildTiming(
            {
              ...leaf.sheetObject.address,
              trackId: leaf.parentTrackId,
              childId: leaf.childId,
              ...timing,
              sequenceVariant,
            },
          )
        })
        previewGsapClipsAtCurrentPlayhead(leaf.sheetObject)
      },
      onDragEnd(dragHappened) {
        // Dragged and brought back: leave the saved timing alone.
        const changed =
          timing.localStart !== childData.localStart ||
          timing.localDuration !== childData.localDuration
        const clipTiming =
          dragHappened && changed ? applyChildTimingToAnimation() : undefined
        temp?.discard()
        temp = undefined
        if (clipTiming) {
          getStudio().transaction(({stateEditors}) => {
            stateEditors.coreByProject.historic.sheetsById.sequence.setGsapTimelineChildTiming(
              {
                ...leaf.sheetObject.address,
                trackId: leaf.parentTrackId,
                childId: leaf.childId,
                ...timing,
                ...clipTiming,
                sequenceVariant,
              },
            )
          })
        }
        previewGsapClipsAtCurrentPlayhead(leaf.sheetObject)
        snapToNone()
      },
    }
  }

  const moveOpts: DragOpts = {
    debugName: 'gsapChildClipMove',
    onDragStart(event) {
      if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
      const toUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
      return startRetimeDrag((dx, event) =>
        moveGsapTimelineChild(
          parent,
          leaf.childData,
          timelineSpan,
          DopeSnap.checkIfMouseEventSnapToPos(event, {ignore: barNode}) ??
            seqClip.start + toUnitSpace(dx),
        ),
      )
    },
  }

  const resizeStartOpts: DragOpts = {
    debugName: 'gsapChildClipResizeStart',
    onDragStart(event) {
      if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
      const toUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
      return startRetimeDrag((dx) =>
        resizeGsapTimelineChildStart(
          parent,
          leaf.childData,
          timelineSpan,
          seqClip.start + toUnitSpace(dx),
        ),
      )
    },
  }

  const resizeEndOpts: DragOpts = {
    debugName: 'gsapChildClipResizeEnd',
    onDragStart(event) {
      if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
      const toUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
      return startRetimeDrag((dx, event) =>
        resizeGsapTimelineChildEnd(
          parent,
          leaf.childData,
          timelineSpan,
          DopeSnap.checkIfMouseEventSnapToPos(event, {
            ignore: endHandleNode,
          }) ?? seqClip.start + seqClip.duration + toUnitSpace(dx),
        ),
      )
    },
  }

  const [isDraggingMove] = useDrag(barNode, moveOpts)
  const [isDraggingStart] = useDrag(startHandleNode, resizeStartOpts)
  const [isDraggingEnd] = useDrag(endHandleNode, resizeEndOpts)
  const isDragging = isDraggingMove || isDraggingStart || isDraggingEnd
  useCssCursorLock(
    isDragging,
    'draggingGsapClip draggingPositionInSequenceEditor',
    'ew-resize',
  )

  return (
    <SequencerClipBarTrackContainer>
      {contextMenu}
      <Tooltip content={leaf.displayLabel}>
        <SequencerClipBar
          ref={barRef}
          $colorScheme="gsapChild"
          style={{left: leftPx, width: widthPx}}
        >
          <SequencerClipBarEdgeHandle ref={startHandleRef} $side="left" />
          <SequencerClipBarEdgeHandle ref={endHandleRef} $side="right" />
        </SequencerClipBar>
      </Tooltip>
    </SequencerClipBarTrackContainer>
  )
}

function useGsapChildClipContextMenu(
  node: HTMLDivElement | null,
  opts: {
    leaf: SequenceEditorTree_GsapChildClip
    sequenceVariant: string
  },
) {
  return useContextMenu(node, {
    displayName: `${ANIMATION_LIBRARY_DISPLAY_NAMES[opts.leaf.parentTrackData.library ?? 'gsap']} child clip`,
    menuItems: (): IContextMenuItem[] => {
      const sheetState = val(
        getStudio()!.atomP.historic.coreByProject[
          opts.leaf.sheetObject.address.projectId
        ].sheetsById[opts.leaf.sheetObject.address.sheetId],
      )
      const track = getSequenceStateFromSheet(sheetState, opts.sequenceVariant)
        ?.tracksByObject[opts.leaf.sheetObject.address.objectKey]?.trackData[
        opts.leaf.parentTrackId
      ]
      if (track?.type !== 'GsapClipTrack') {
        return []
      }
      const entry = getAnimationEntry(
        opts.leaf.sheetObject,
        track.gsapAnimationId,
      )
      const baseline = resolveGsapClipBaselineTiming(track, entry)
      if (
        !baseline ||
        !gsapTimelineChildTimingDeviatesFromBaseline(
          track,
          opts.leaf.childId,
          baseline,
        )
      ) {
        return []
      }
      return [
        {
          type: 'normal',
          label: 'Reset to original state',
          callback: () => {
            const address = {
              ...opts.leaf.sheetObject.address,
              trackId: opts.leaf.parentTrackId,
              childId: opts.leaf.childId,
              sequenceVariant: opts.sequenceVariant,
            }
            // Only the live timeline knows how long it is with the child reset.
            const original = baseline.timelineChildren?.find(
              ({childId}) => childId === opts.leaf.childId,
            )
            let timelineSpan: number | undefined
            if (entry?.animation && original) {
              const adapter = adapterForEntry(entry)
              applyTimelineChildTimingToGsap(
                adapter,
                entry.animation,
                (track.timelineChildren ?? []).map((child) =>
                  child.childId === original.childId ? original : child,
                ),
                entry.timelineChildById,
                entry.onRebuildTimeline,
              )
              timelineSpan = readTimelineSpanSeconds(
                adapter,
                entry.animation,
                track.timelineSpan ?? track.duration,
              )
            }
            getStudio().transaction(({stateEditors}) => {
              stateEditors.coreByProject.historic.sheetsById.sequence.resetGsapTimelineChildToOriginal(
                {...address, timelineSpan},
              )
            })
            previewGsapClipsAtCurrentPlayhead(opts.leaf.sheetObject)
          },
        },
      ]
    },
  })
}

export default GsapChildClipTrackRow
