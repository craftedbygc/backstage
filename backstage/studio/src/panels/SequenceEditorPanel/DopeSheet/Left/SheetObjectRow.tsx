import type {SequenceEditorTree_SheetObject} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {sheetObjectRowFoldsItsClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import {usePrism} from '@unseenco/backstage/react'
import AnyCompositeRow from './AnyCompositeRow'
import {decideSheetObjectChildRow} from './PropWithChildrenRow'
import GsapChildClipLeftRow from './GsapChildClipRow'
import GsapScrollTriggerChildLeftRow from './GsapScrollTriggerChildRow'
import {setCollapsedSheetItem} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import {
  gsapKindBadgeForSheetObject,
  libraryOfSheetObject,
  renderGsapListLabel,
} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {
  getDopeSheetSelectionFromLayoutP,
  isSheetObjectSequencerSelected,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'

import ClipUsesTag from '@unseenco/backstage/studio/sequenceClips/ClipUsesTag'

const LeftSheetObjectRow: React.FC<{
  leaf: SequenceEditorTree_SheetObject
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  const gsapClip = leaf.gsapClip
  const gsapScrollTrigger = leaf.gsapScrollTrigger
  const foldsItsClip = sheetObjectRowFoldsItsClip(leaf)
  const hasScrollTriggerTimelineChildren =
    gsapScrollTrigger?.kind === 'timeline' &&
    leaf.children.some((child) => child.type === 'gsapScrollTriggerChild')
  const isCollapsed = foldsItsClip
    ? gsapClip!.isCollapsed
    : hasScrollTriggerTimelineChildren
      ? gsapScrollTrigger!.isCollapsed
      : leaf.isCollapsed

  const toggleCollapsed = () => {
    if (foldsItsClip && gsapClip) {
      setCollapsedSheetItem(!gsapClip.isCollapsed, {
        sheetAddress: leaf.sheetObject.address,
        sheetItemKey: createStudioSheetItemKey.forSheetObjectGsapClipTrack(
          leaf.sheetObject,
          gsapClip.trackId,
        ),
      })
      return
    }
    if (hasScrollTriggerTimelineChildren && gsapScrollTrigger) {
      setCollapsedSheetItem(!gsapScrollTrigger.isCollapsed, {
        sheetAddress: leaf.sheetObject.address,
        sheetItemKey:
          createStudioSheetItemKey.forSheetObjectGsapScrollTriggerTrack(
            leaf.sheetObject,
            gsapScrollTrigger.scrollTriggerId,
          ),
      })
      return
    }
    setCollapsedSheetItem(!leaf.isCollapsed, {
      sheetAddress: leaf.sheetObject.address,
      sheetItemKey: leaf.sheetItemKey,
    })
  }

  const rowLabel = leaf.displayLabel ?? leaf.sheetObject.address.objectKey
  const gsapKind = gsapKindBadgeForSheetObject(leaf.sheetObject)

  const isSelected = usePrism(
    () =>
      isSheetObjectSequencerSelected(
        leaf.sheetObject,
        getDopeSheetSelectionFromLayoutP(layoutP),
      ),
    [leaf.sheetObject, layoutP],
  )

  return (
    <AnyCompositeRow
      leaf={leaf}
      label={renderGsapListLabel(
        gsapKind,
        rowLabel,
        libraryOfSheetObject(leaf.sheetObject),
      )}
      isCollapsed={isCollapsed}
      hasFoldedRows={gsapClip?.hasParts}
      acts={<ClipUsesTag sheetObject={leaf.sheetObject} />}
      isSelected={isSelected}
      toggleSelect={() => {
        // set selection to this sheet object on click
        getStudio().transaction(({stateEditors}) => {
          stateEditors.studio.historic.panels.outline.selection.set([
            leaf.sheetObject,
          ])
        })
      }}
      toggleCollapsed={toggleCollapsed}
    >
      {leaf.children.map((child) => {
        if (child.type === 'gsapChildClip') {
          return <GsapChildClipLeftRow leaf={child} key={child.childId} />
        }
        if (child.type === 'gsapScrollTriggerChild') {
          return (
            <GsapScrollTriggerChildLeftRow
              leaf={child}
              key={'st-child-' + child.childId}
            />
          )
        }
        return decideSheetObjectChildRow(child)
      })}
    </AnyCompositeRow>
  )
}

export default LeftSheetObjectRow
