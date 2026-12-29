import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {SequenceClipSource} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {Atom, val} from '@unseenco/backstage/dataverse'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {canPlayClipSource} from './clipModel'

type AddClipRequest = {
  obj: SheetObject
  /** What the clips play, once it is picked. */
  source?: SequenceClipSource
  /** Ticked to get a clip too, here or in the outline, in that order. */
  others: SheetObject[]
}

/** What the "Add animation from…" dialog is open for. */
export const addClipRequest = new Atom<AddClipRequest | undefined>(undefined)

export const closeAddClipDialog = () => addClipRequest.set(undefined)

export const pickAddClipSource = (source: SequenceClipSource) =>
  addClipRequest.reduce((request) => request && {...request, source})

export const toggleAddClipTarget = (obj: SheetObject) =>
  addClipRequest.reduce(
    (request) =>
      request && {
        ...request,
        others: request.others.includes(obj)
          ? request.others.filter((o) => o !== obj)
          : [...request.others, obj],
      },
  )

/** The sheet that the "Add sheet" dialog is open for. */
export const addSheetClipRequest = new Atom<{sheet: Sheet} | undefined>(
  undefined,
)

export const closeAddSheetClipDialog = () => addSheetClipRequest.set(undefined)

/** The menu item that opens that dialog. */
export const getAddSheetClipMenuItems = (sheet: Sheet): ContextMenuItem[] => [
  {
    type: 'normal',
    label: 'Add sheet to sequence…',
    callback: () => addSheetClipRequest.set({sheet}),
  },
]

/** Whether an object can get a clip along with the one the dialog is open for. */
export const canBeAddClipTarget = (
  {obj, source}: AddClipRequest,
  other: SheetObject,
): boolean =>
  other !== obj &&
  other.sheet === obj.sheet &&
  !isGsapSheetObjectKey(other.address.objectKey) &&
  (!source ||
    (other.address.objectKey !== source.objectKey &&
      canPlayClipSource(other, source)))

/**
 * The tick box an object has in the outline while the dialog is open. Reactive.
 * `null` when it has none.
 */
export function getAddClipTick(
  obj: SheetObject,
): {checked: boolean; disabled: boolean; title: string} | null {
  const request = val(addClipRequest.pointer)
  if (request?.obj === obj) {
    return {checked: true, disabled: true, title: 'Gets the animation'}
  }
  return request && canBeAddClipTarget(request, obj)
    ? {
        checked: request.others.includes(obj),
        disabled: false,
        title: 'Add the animation to this object too',
      }
    : null
}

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
        addClipRequest.set({obj, others: []})
      },
    },
  ]
}
