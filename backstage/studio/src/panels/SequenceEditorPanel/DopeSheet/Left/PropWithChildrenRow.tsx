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
import GsapClipTrackRow from './GsapClipTrackRow'
import SequenceClipLeftRow from './SequenceClipRow'
import GsapChildClipLeftRow from './GsapChildClipRow'
import GsapPartLeftRow from './GsapPartRow'
import GsapScrollTriggerTrackLeftRow from './GsapScrollTriggerTrackRow'
import GsapScrollTriggerChildLeftRow from './GsapScrollTriggerChildRow'
import React from 'react'
import AnyCompositeRow from './AnyCompositeRow'
import PrimitivePropRow from './PrimitivePropRow'
import {setCollapsedSheetItem} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import getStudio from '@unseenco/backstage/studio/getStudio'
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
): React.ReactElement => {
  if (leaf.type === 'gsapScrollTriggerTrack') {
    return virtualRow('st-' + leaf.scrollTriggerId, leaf, () => (
      <GsapScrollTriggerTrackLeftRow leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapScrollTriggerChild') {
    return virtualRow('st-child-' + leaf.childId, leaf, () => (
      <GsapScrollTriggerChildLeftRow leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapChildClip') {
    return virtualRow('gsap-child-' + leaf.childId, leaf, () => (
      <GsapChildClipLeftRow leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapPart') {
    return virtualRow('gsap-part-' + leaf.partId, leaf, () => (
      <GsapPartLeftRow leaf={leaf} />
    ))
  }
  if (leaf.type === 'gsapClipTrack') {
    return virtualRow('gsap-' + leaf.trackId, leaf, () => (
      <GsapClipTrackRow leaf={leaf} />
    ))
  }
  if (leaf.type === 'sequenceClip') {
    return virtualRow('clip-' + leaf.clip.trackId, leaf, () => (
      <SequenceClipLeftRow leaf={leaf} />
    ))
  }
  return decideRowByPropType(leaf)
}

export const decideRowByPropType = (
  leaf: SequenceEditorTree_PropWithChildren | SequenceEditorTree_PrimitiveProp,
): React.ReactElement => {
  const key = 'prop' + leaf.pathToProp[leaf.pathToProp.length - 1]
  return virtualRow(key, leaf, () =>
    !leaf.shouldRender ? null : leaf.type === 'propWithChildren' ? (
      <PropWithChildrenRow leaf={leaf} />
    ) : (
      <PrimitivePropRow leaf={leaf} />
    ),
  )
}

const PropWithChildrenRow: React.FC<{
  leaf: SequenceEditorTree_PropWithChildren
}> = ({leaf}) => {
  return (
    <AnyCompositeRow
      leaf={leaf}
      label={leaf.pathToProp[leaf.pathToProp.length - 1]}
      isCollapsed={leaf.isCollapsed}
      toggleSelect={() => {
        getStudio().transaction(({stateEditors}) => {
          stateEditors.studio.historic.panels.outline.selection.set([
            leaf.sheetObject,
          ])
        })
      }}
      toggleCollapsed={() =>
        setCollapsedSheetItem(!leaf.isCollapsed, {
          sheetAddress: leaf.sheetObject.address,
          sheetItemKey: leaf.sheetItemKey,
        })
      }
    >
      {leaf.children.map((propLeaf) => decideRowByPropType(propLeaf))}
    </AnyCompositeRow>
  )
}

export default PropWithChildrenRow
