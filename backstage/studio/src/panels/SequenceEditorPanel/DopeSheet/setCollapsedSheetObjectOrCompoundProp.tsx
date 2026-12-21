import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'

export function setCollapsedSheetItem(
  isCollapsed: boolean,
  toCollapse: {
    sheetAddress: WithoutSheetInstance<SheetAddress>
    sheetItemKey: StudioSheetItemKey
  },
) {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.sequenceEditorCollapsableItems.set(
      {
        ...toCollapse.sheetAddress,
        studioSheetItemKey: toCollapse.sheetItemKey,
        isCollapsed,
      },
    )
  })
}

/** Sets many items at once, in one transaction. */
export function setCollapsedSheetItems(
  isCollapsed: boolean,
  items: Array<{
    sheetAddress: WithoutSheetInstance<SheetAddress>
    sheetItemKey: StudioSheetItemKey
  }>,
) {
  getStudio().transaction(({stateEditors}) => {
    for (const item of items) {
      stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.sequenceEditorCollapsableItems.set(
        {
          ...item.sheetAddress,
          studioSheetItemKey: item.sheetItemKey,
          isCollapsed,
        },
      )
    }
  })
}
