import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_GsapPart} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import {
  SequencerClipBar,
  SequencerClipBarTrackContainer,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/sequencerClipBar'
import RightRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Row'
import {gsapClipBarLayoutInScaledSpace} from './gsapClipBarLayout'

/** A read-only line of a tween's inner timing: a bar per keyframe step. */
const GsapPartTrackRow: React.FC<{
  leaf: SequenceEditorTree_GsapPart
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) =>
  usePrism(() => {
    const scaledSpace = {
      fromUnitSpace: val(layoutP.scaledSpace.fromUnitSpace),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
    }
    const node = (
      <SequencerClipBarTrackContainer>
        {leaf.bars.map((bar, i) => {
          const {leftPx, widthPx} = gsapClipBarLayoutInScaledSpace(
            bar,
            scaledSpace,
          )
          return (
            <SequencerClipBar
              key={i}
              $colorScheme="gsapPart"
              $interactive={false}
              style={{left: leftPx, width: widthPx}}
            />
          )
        })}
      </SequencerClipBarTrackContainer>
    )
    return (
      <RightRow layoutP={layoutP} leaf={leaf} isCollapsed={false} node={node} />
    )
  }, [leaf, layoutP])

export default GsapPartTrackRow
