import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceEditorTree_AllRowTypes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {sheetObjectRowFoldsItsClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'

type CollapsibleItem = {
  sheetAddress: WithoutSheetInstance<SheetAddress>
  sheetItemKey: StudioSheetItemKey
}

/**
 * Every row under `root` (not `root` itself) that has a chevron, with the key its
 * own toggle uses. Collapsed rows still hold their children, so this reaches
 * rows that aren't on screen. A clip or child whose parts are folded holds no rows
 * for them, only `hasParts`.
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
        const {gsapClip, gsapScrollTrigger, sheetObject} = node
        if (node.children.length === 0 && !gsapClip?.hasParts) break
        let sheetItemKey = node.sheetItemKey
        if (gsapClip && sheetObjectRowFoldsItsClip(node)) {
          sheetItemKey = createStudioSheetItemKey.forSheetObjectGsapClipTrack(
            sheetObject,
            gsapClip.trackId,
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
      case 'gsapChildClip':
      case 'gsapScrollTriggerTrack':
        if (node.children.length > 0 || ('hasParts' in node && node.hasParts)) {
          items.push({
            sheetAddress: node.sheetObject.address,
            sheetItemKey: node.sheetItemKey,
          })
        }
        break
      case 'sheet':
      case 'primitiveProp':
      case 'sequenceClip':
      case 'pathLane':
      case 'gsapPart':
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
