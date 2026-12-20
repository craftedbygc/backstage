import type {SequenceEditorTree_SheetChild} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import LeftSheetObjectRow from './Left/SheetObjectRow'
import LeftObjectNamespaceRow from './Left/ObjectNamespaceRow'
import RightSheetObjectRow from './Right/SheetObjectRow'
import RightObjectNamespaceRow from './Right/ObjectNamespaceRow'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'

export function decideLeftSheetChildRow(
  child: SequenceEditorTree_SheetChild,
  layoutP: Pointer<SequenceEditorPanelLayout>,
): React.ReactElement {
  if (child.type === 'objectNamespace') {
    return virtualRow(
      'objectNamespace-' + child.namespacePath.join('/'),
      child,
      () => <LeftObjectNamespaceRow layoutP={layoutP} leaf={child} />,
    )
  }
  return virtualRow(
    'sheetObject-' + uniqueKeyForAnyObject(child.sheetObject),
    child,
    () => <LeftSheetObjectRow layoutP={layoutP} leaf={child} />,
  )
}

export function decideRightSheetChildRow(
  child: SequenceEditorTree_SheetChild,
  layoutP: Pointer<SequenceEditorPanelLayout>,
): React.ReactElement {
  if (child.type === 'objectNamespace') {
    return virtualRow(
      'objectNamespace-' + child.namespacePath.join('/'),
      child,
      () => <RightObjectNamespaceRow layoutP={layoutP} leaf={child} />,
    )
  }
  return virtualRow(
    'sheetObject-' + child.sheetObject.address.objectKey,
    child,
    () => <RightSheetObjectRow layoutP={layoutP} leaf={child} />,
  )
}
