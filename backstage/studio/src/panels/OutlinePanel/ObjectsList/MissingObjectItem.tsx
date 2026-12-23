import type Sheet from '@unseenco/backstage/sheets/Sheet'
import React from 'react'
import BaseItem, {
  RowTag,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {ObjectIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import {deleteObjects} from '@unseenco/backstage/studio/utils/createdObjects'
import type {MissingObject} from '@unseenco/backstage/studio/utils/createdObjects'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'

/** A saved object that its factory couldn't make, so all it can do is go. */
export const MissingObjectItem: React.FC<{
  sheet: Sheet
  missing: MissingObject
  label: React.ReactNode
  depth: number
}> = ({sheet, missing, label, depth}) => {
  const [headerRef, headerNode] = useRefAndState<HTMLDivElement | null>(null)
  const [contextMenu] = useContextMenu(headerNode, {
    displayName: missing.reason,
    menuItems: [
      {
        type: 'normal',
        label: 'Delete',
        danger: true,
        callback: () =>
          deleteObjects([{...sheet.address, objectKey: missing.objectKey}]),
      },
    ],
  })

  return (
    <>
      {contextMenu}
      <BaseItem
        label={label}
        depth={depth}
        selectionStatus="not-selectable"
        headerRef={headerRef}
        missing
        tooltip={`${missing.reason}. Its values are kept. Right-click to delete it.`}
        icon={<ObjectIcon />}
        end={<RowTag dim>{missing.reason}</RowTag>}
      />
    </>
  )
}
