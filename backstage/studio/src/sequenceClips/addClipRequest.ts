import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {Atom} from '@unseenco/backstage/dataverse'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

/** The object "Add animation from…" is open for. */
export const addClipRequest = new Atom<{obj: SheetObject} | undefined>(
  undefined,
)

export const closeAddClipDialog = () => addClipRequest.set(undefined)

/** The menu item that opens the dialog, for an object that can have clips. */
export function getAddClipMenuItems(
  obj: SheetObject,
  /** The variant the menu is for, when that may not be the shown one. */
  variant?: SequenceVariantId,
): ContextMenuItem[] {
  if (isBackstageLiteStudio() || isGsapSheetObjectKey(obj.address.objectKey)) {
    return []
  }
  return [
    {
      type: 'normal',
      label: 'Add animation from…',
      callback: () => {
        if (variant) setStudioActiveSequenceVariant(obj.sheet.address, variant)
        addClipRequest.set({obj})
      },
    },
  ]
}
