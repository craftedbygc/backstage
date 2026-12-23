import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {
  SequenceEditorTree_GsapChildClip,
  SequenceEditorTree_GsapPart,
  SequenceEditorTree_GsapClipTrack,
  SequenceEditorTree_GsapScrollTriggerChild,
  SequenceEditorTree_GsapScrollTriggerTrack,
  SequenceEditorTree_PrimitiveProp,
  SequenceEditorTree_PropWithChildren,
  SequenceEditorTree_SequenceClip,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import GsapClipTrackRow from './GsapClipTrack/GsapClipTrackRow'
import SequenceClipRow from './SequenceClipRow'
import GsapChildClipTrackRow from './GsapClipTrack/GsapChildClipTrackRow'
import GsapPartTrackRow from './GsapClipTrack/GsapPartTrackRow'
import GsapScrollTriggerTrackRow, {
  GsapScrollTriggerChildTrackRow,
} from './GsapScrollTriggerTrack/GsapScrollTriggerTrackRow'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import PrimitivePropRow from './PrimitivePropRow'
import RightRow from './Row'
import AggregatedKeyframeTrack from './AggregatedKeyframeTrack/AggregatedKeyframeTrack'
import {collectAggregateKeyframesInPrism} from './collectAggregateKeyframes'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  ProvideLogger,
  useLogger,
} from '@unseenco/backstage/studio/uiComponents/useLogger'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'

export const decideSheetObjectChildRow = (
  leaf:
    | SequenceEditorTree_PropWithChildren
    | SequenceEditorTree_PrimitiveProp
    | SequenceEditorTree_SequenceClip
    | SequenceEditorTree_GsapClipTrack
    | SequenceEditorTree_GsapChildClip
    | SequenceEditorTree_GsapPart
    | SequenceEditorTree_GsapScrollTriggerTrack
    | SequenceEditorTree_GsapScrollTriggerChild,
  layoutP: Pointer<SequenceEditorPanelLayout>,
): React.ReactElement => {
  if (leaf.type === 'gsapScrollTriggerChild') {
    return virtualRow('st-child-' + leaf.childId, leaf, () => (
      <GsapScrollTriggerChildTrackRow layoutP={layoutP} leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapScrollTriggerTrack') {
    return virtualRow('st-' + leaf.scrollTriggerId, leaf, () => (
      <GsapScrollTriggerTrackRow layoutP={layoutP} leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapChildClip') {
    return virtualRow('gsap-child-' + leaf.childId, leaf, () => (
      <GsapChildClipTrackRow
        layoutP={layoutP}
        leaf={leaf}
        sequenceVariant={
          getStudioActiveSequenceVariant(leaf.sheetObject.sheet.address) ?? ''
        }
      />
    ))
  }
  if (leaf.type === 'gsapPart') {
    return virtualRow('gsap-part-' + leaf.partId, leaf, () => (
      <GsapPartTrackRow layoutP={layoutP} leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapClipTrack') {
    return virtualRow('gsap-' + leaf.trackId, leaf, () => (
      <GsapClipTrackRow layoutP={layoutP} leaf={leaf} />
    ))
  }
  if (leaf.type === 'sequenceClip') {
    return virtualRow('clip-' + leaf.clip.trackId, leaf, () => (
      <SequenceClipRow layoutP={layoutP} leaf={leaf} />
    ))
  }
  return decideRowByPropType(leaf, layoutP)
}

export const decideRowByPropType = (
  leaf: SequenceEditorTree_PropWithChildren | SequenceEditorTree_PrimitiveProp,
  layoutP: Pointer<SequenceEditorPanelLayout>,
): React.ReactElement =>
  virtualRow('prop' + leaf.pathToProp[leaf.pathToProp.length - 1], leaf, () =>
    leaf.type === 'propWithChildren' ? (
      <RightPropWithChildrenRow layoutP={layoutP} viewModel={leaf} />
    ) : (
      <PrimitivePropRow layoutP={layoutP} leaf={leaf} />
    ),
  )

const RightPropWithChildrenRow: React.FC<{
  viewModel: SequenceEditorTree_PropWithChildren
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({viewModel, layoutP}) => {
  const logger = useLogger(
    'RightPropWithChildrenRow',
    viewModel.pathToProp.join(),
  )
  return usePrism(() => {
    const aggregatedKeyframes = collectAggregateKeyframesInPrism(viewModel)

    const node = (
      <AggregatedKeyframeTrack
        layoutP={layoutP}
        aggregatedKeyframes={aggregatedKeyframes}
        viewModel={viewModel}
      />
    )

    return (
      <ProvideLogger logger={logger}>
        <RightRow
          layoutP={layoutP}
          leaf={viewModel}
          node={node}
          isCollapsed={viewModel.isCollapsed}
        >
          {viewModel.children.map((propLeaf) =>
            decideRowByPropType(propLeaf, layoutP),
          )}
        </RightRow>
      </ProvideLogger>
    )
  }, [viewModel, layoutP])
}

export default RightPropWithChildrenRow
