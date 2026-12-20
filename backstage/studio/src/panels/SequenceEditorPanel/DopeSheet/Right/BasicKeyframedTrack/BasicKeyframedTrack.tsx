// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- prop type only
import type {BasicKeyframedTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_PrimitiveProp} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useMemo} from 'react'
import styles from './BasicKeyframedTrack.module.css'
import SingleKeyframeEditor from './KeyframeEditor/SingleKeyframeEditor'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {arePathsEqual} from '@unseenco/backstage-shared/utils/addresses'
import type {KeyframeWithPathToPropFromCommonRoot} from '@unseenco/backstage/studio/store/types'
import KeyframeSnapTarget, {
  snapPositionsStateD,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import {
  getStudioSequence,
  getStudioTrackSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

import {basicKeyframedTracksEqualForDopeSheetChrome} from './KeyframeEditor/keyframeDopeSheetVisualEqual'

type BasicKeyframedTracksProps = {
  leaf: SequenceEditorTree_PrimitiveProp
  layoutP: Pointer<SequenceEditorPanelLayout>
  trackData: BasicKeyframedTrack
}

function basicKeyframedTrackPropsAreEqual(
  prev: BasicKeyframedTracksProps,
  next: BasicKeyframedTracksProps,
): boolean {
  return (
    prev.layoutP === next.layoutP &&
    prev.leaf === next.leaf &&
    basicKeyframedTracksEqualForDopeSheetChrome(prev.trackData, next.trackData)
  )
}

const BasicKeyframedTrack: React.FC<BasicKeyframedTracksProps> = React.memo(
  (props) => {
    const {layoutP, trackData, leaf} = props
    const [containerRef, containerNode] = useRefAndState<HTMLDivElement | null>(
      null,
    )
    const {selectedKeyframeIds, selection} = usePrism(() => {
      const selectionAtom = val(layoutP.selectionAtom)
      const selectedKeyframeIds = val(
        selectionAtom.pointer.current.byObjectKey[
          leaf.sheetObject.address.objectKey
        ].byTrackId[leaf.trackId].byKeyframeId,
      )
      if (selectedKeyframeIds) {
        return {
          selectedKeyframeIds,
          selection: val(selectionAtom.pointer.current),
        }
      } else {
        return {
          selectedKeyframeIds: {},
          selection: undefined,
        }
      }
    }, [layoutP, leaf.trackId])

    const [contextMenu, _, isOpen] = useBasicKeyframedTrackContextMenu(
      containerNode,
      props,
    )

    const snapPositionsState = useVal(snapPositionsStateD)

    const snapPositions =
      (snapPositionsState.mode === 'snapToSome'
        ? snapPositionsState.positions[leaf.sheetObject.address.objectKey]?.[
            leaf.trackId
          ]
        : undefined) ?? []

    const snapToAllKeyframes = snapPositionsState.mode === 'snapToAll'

    const track = useMemo(
      () => ({
        data: trackData,
        id: leaf.trackId,
        sheetObject: props.leaf.sheetObject,
      }),
      [trackData, leaf.trackId],
    )

    const keyframeEditors = trackData.keyframes.map((kf, index) => (
      <SingleKeyframeEditor
        key={'keyframe-' + kf.id}
        itemKey={createStudioSheetItemKey.forTrackKeyframe(
          leaf.sheetObject,
          leaf.trackId,
          kf.id,
        )}
        keyframe={kf}
        index={index}
        track={track}
        layoutP={layoutP}
        leaf={leaf}
        selection={selectedKeyframeIds[kf.id] === true ? selection : undefined}
        nextIsSelected={
          index + 1 < trackData.keyframes.length &&
          selectedKeyframeIds[trackData.keyframes[index + 1].id] === true
        }
      />
    ))

    const snapTargets = snapPositions.map((position) => (
      <KeyframeSnapTarget
        key={'snap-target-' + position}
        layoutP={layoutP}
        leaf={leaf}
        position={position}
      />
    ))

    const additionalSnapTargets = !snapToAllKeyframes
      ? null
      : trackData.keyframes.map((kf) => (
          <KeyframeSnapTarget
            key={`additionalSnapTarget-${kf.id}`}
            layoutP={layoutP}
            leaf={leaf}
            position={kf.position}
          />
        ))

    return (
      <div
        ref={containerRef}
        className={styles.track}
        data-hl={isOpen ? '' : undefined}
        style={{
          ['--sequencer-track-row-height' as string]: `${leaf.nodeHeight}px`,
        }}
      >
        {keyframeEditors}
        {snapTargets}
        <>{additionalSnapTargets}</>
        {contextMenu}
      </div>
    )
  },
  basicKeyframedTrackPropsAreEqual,
)

BasicKeyframedTrack.displayName = `BasicKeyframedTrack`

export default BasicKeyframedTrack

function useBasicKeyframedTrackContextMenu(
  node: HTMLDivElement | null,
  props: BasicKeyframedTracksProps,
) {
  return useContextMenu(node, {
    displayName: 'Keyframe Track',
    menuItems: () => {
      const selectionKeyframes =
        val(
          getStudio()!.atomP.ahistoric.clipboard.keyframesWithRelativePaths,
        ) ?? []

      return [pasteKeyframesContextMenuItem(props, selectionKeyframes)]
    },
  })
}

function pasteKeyframesContextMenuItem(
  props: BasicKeyframedTracksProps,
  keyframes: KeyframeWithPathToPropFromCommonRoot[],
): IContextMenuItem {
  return {
    type: 'normal',
    label: 'Paste Keyframes',
    enabled: keyframes.length > 0,
    callback: () => {
      const sheet = val(props.layoutP.sheet)
      const sequence = getStudioSequence(sheet)

      const firstPath = keyframes[0]?.pathToProp
      const singleTrackKeyframes = keyframes
        .filter(({keyframe, pathToProp}) =>
          arePathsEqual(firstPath, pathToProp),
        )
        .map(({keyframe, pathToProp}) => keyframe)

      getStudio()!.transaction(({stateEditors}) => {
        sequence.position = sequence.closestGridPosition(sequence.position)
        const keyframeOffset = earliestKeyframe(singleTrackKeyframes)?.position!

        for (const keyframe of singleTrackKeyframes) {
          stateEditors.coreByProject.historic.sheetsById.sequence.setKeyframeAtPosition(
            {
              ...props.leaf.sheetObject.address,
              trackId: props.leaf.trackId,
              position: sequence.position + keyframe.position - keyframeOffset,
              handles: keyframe.handles,
              value: keyframe.value,
              snappingFunction: sequence.closestGridPosition,
              type: keyframe.type,
              sequenceVariant: getStudioTrackSequenceVariant(
                props.leaf.sheetObject,
                props.leaf.trackId,
              ),
            },
          )
        }
      })
    },
  }
}

function earliestKeyframe(keyframes: Keyframe[]) {
  let curEarliest: Keyframe | null = null
  for (const keyframe of keyframes) {
    if (curEarliest === null || keyframe.position < curEarliest.position) {
      curEarliest = keyframe
    }
  }
  return curEarliest
}
