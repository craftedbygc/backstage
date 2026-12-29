import type {SequenceEditorTree_GsapClipTrack} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import React from 'react'
import AnyCompositeRow from './AnyCompositeRow'
import GsapChildClipLeftRow from './GsapChildClipRow'
import GsapPartLeftRow from './GsapPartRow'
import {setCollapsedSheetItem} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
import {
  gsapKindBadgeForClipHasTimelineChildren,
  renderGsapListLabel,
} from '@unseenco/backstage/studio/gsap/GsapKindBadge'

const GsapClipTrackLeftRow: React.FC<{
  leaf: SequenceEditorTree_GsapClipTrack
}> = ({leaf}) => {
  const clipKind = gsapKindBadgeForClipHasTimelineChildren(
    (leaf.trackData.timelineChildren?.length ?? 0) > 0,
  )
  const clipLabel = renderGsapListLabel(
    clipKind,
    leaf.displayLabel,
    leaf.trackData.library ?? 'gsap',
  )

  return (
    <AnyCompositeRow
      leaf={leaf}
      label={clipLabel}
      isCollapsed={leaf.isCollapsed}
      hasFoldedRows={leaf.hasParts}
      toggleSelect={() => {
        selectSheetObjectInOutline(leaf.sheetObject)
      }}
      toggleCollapsed={() =>
        setCollapsedSheetItem(!leaf.isCollapsed, {
          sheetAddress: leaf.sheetObject.address,
          sheetItemKey: leaf.sheetItemKey,
        })
      }
    >
      {leaf.children.map((child) =>
        child.type === 'gsapPart' ? (
          virtualRow(child.partId, child, () => (
            <GsapPartLeftRow leaf={child} />
          ))
        ) : (
          <GsapChildClipLeftRow leaf={child} key={child.childId} />
        ),
      )}
    </AnyCompositeRow>
  )
}

export default GsapClipTrackLeftRow
