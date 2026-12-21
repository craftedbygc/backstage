import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceEditorTree_AllRowTypes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'

export type CollapsibleItem = {
  sheetAddress: WithoutSheetInstance<SheetAddress>
  sheetItemKey: StudioSheetItemKey
}

/**
 * Every row under `root` (not `root` itself) that has a chevron, with the key its
 * own toggle uses. Collapsed rows still hold their children, so this reaches
 * rows that aren't on screen.
 */
export function collectCollapsibles(
  root: SequenceEditorTree_AllRowTypes,
): CollapsibleItem[] {
  const items: CollapsibleItem[] = []

  const visit = (node: SequenceEditorTree_AllRowTypes) => {
    switch (node.type) {
      case 'objectNamespace':
        items.push({
          sheetAddress: node.sheetAddress,
          sheetItemKey: node.sheetItemKey,
        })
        break
      case 'sheetObject': {
        if (node.children.length === 0) break
        const {gsapClip, gsapScrollTrigger, sheetObject} = node
        let sheetItemKey = node.sheetItemKey
        if ((gsapClip?.trackData.timelineChildren?.length ?? 0) > 0) {
          sheetItemKey = createStudioSheetItemKey.forSheetObjectGsapClipTrack(
            sheetObject,
            gsapClip!.trackId,
          )
        } else if (
          gsapScrollTrigger?.kind === 'timeline' &&
          node.children.some((c) => c.type === 'gsapScrollTriggerChild')
        ) {
          sheetItemKey =
            createStudioSheetItemKey.forSheetObjectGsapScrollTriggerTrack(
              sheetObject,
              gsapScrollTrigger.scrollTriggerId,
            )
        }
        items.push({sheetAddress: sheetObject.address, sheetItemKey})
        break
      }
      case 'propWithChildren':
      case 'gsapClipTrack':
      case 'gsapScrollTriggerTrack':
        if (node.children.length > 0) {
          items.push({
            sheetAddress: node.sheetObject.address,
            sheetItemKey: node.sheetItemKey,
          })
        }
        break
      case 'sheet':
      case 'primitiveProp':
      case 'gsapChildClip':
      case 'gsapScrollTriggerChild':
        break
    }
    if ('children' in node) {
      for (const child of node.children) visit(child)
    }
  }

  if ('children' in root) {
    for (const child of root.children) visit(child)
  }
  return items
}
