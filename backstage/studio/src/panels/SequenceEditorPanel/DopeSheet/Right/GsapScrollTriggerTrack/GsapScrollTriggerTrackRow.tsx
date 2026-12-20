import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {
  SequenceEditorTree_GsapScrollTriggerChild,
  SequenceEditorTree_GsapScrollTriggerTrack,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import {
  SequencerClipBar,
  SequencerClipBarLabel,
  SequencerClipBarTrackContainer,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/sequencerClipBar'
import RightRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Row'
import {gsapClipBarLayoutInScaledSpace} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/GsapClipTrack/gsapClipBarLayout'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'

const ReadOnlyBar: React.FC<{
  layout: {start: number; duration: number}
  layoutP: Pointer<SequenceEditorPanelLayout>
  label?: string
  variant: 'parent' | 'child'
  sheetObject: SheetObject
}> = ({layout, layoutP, label, variant, sheetObject}) => {
  const scaledSpace = usePrism(
    () => ({
      fromUnitSpace: val(layoutP.scaledSpace.fromUnitSpace),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
    }),
    [layoutP],
  )
  const {leftPx, widthPx} = gsapClipBarLayoutInScaledSpace(layout, scaledSpace)

  return (
    <SequencerClipBarTrackContainer>
      <SequencerClipBar
        $colorScheme={
          variant === 'parent' ? 'scrollTrigger' : 'scrollTriggerChild'
        }
        $interactive={false}
        style={{left: leftPx, width: widthPx}}
        onClick={() => {
          selectSheetObjectInOutline(sheetObject)
        }}
        role="button"
        tabIndex={-1}
      >
        {label ? <SequencerClipBarLabel>{label}</SequencerClipBarLabel> : null}
      </SequencerClipBar>
    </SequencerClipBarTrackContainer>
  )
}

export const GsapScrollTriggerTrackBarForTreeLeaf: React.FC<{
  leaf: SequenceEditorTree_GsapScrollTriggerTrack
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => (
  <ReadOnlyBar
    layout={leaf.layout}
    layoutP={layoutP}
    label={leaf.displayLabel}
    variant="parent"
    sheetObject={leaf.sheetObject}
  />
)

const GsapScrollTriggerTrackRow: React.FC<{
  leaf: SequenceEditorTree_GsapScrollTriggerTrack
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  return usePrism(() => {
    const node = (
      <GsapScrollTriggerTrackBarForTreeLeaf leaf={leaf} layoutP={layoutP} />
    )
    return (
      <RightRow
        layoutP={layoutP}
        leaf={leaf}
        isCollapsed={leaf.isCollapsed}
        node={node}
      >
        {leaf.children.map((child) => (
          <GsapScrollTriggerChildTrackRow
            key={child.childId}
            leaf={child}
            layoutP={layoutP}
          />
        ))}
      </RightRow>
    )
  }, [leaf, layoutP])
}

const GsapScrollTriggerChildTrackRow: React.FC<{
  leaf: SequenceEditorTree_GsapScrollTriggerChild
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  return usePrism(() => {
    const node = (
      <ReadOnlyBar
        layout={leaf.layout}
        layoutP={layoutP}
        label={leaf.displayLabel}
        variant="child"
        sheetObject={leaf.sheetObject}
      />
    )
    return (
      <RightRow layoutP={layoutP} leaf={leaf} isCollapsed={false} node={node} />
    )
  }, [leaf, layoutP])
}

export {GsapScrollTriggerChildTrackRow}

export default GsapScrollTriggerTrackRow
