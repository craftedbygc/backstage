/** Menu items that work the same for one object and for several. */
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {getPasteMenuItems} from '@unseenco/backstage/studio/propEditors/copyPasteValues'
import {
  canResetObject,
  canRevertObject,
  resetObject,
  revertObject,
} from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  deleteObjects,
  duplicateObjects,
  isCreatedObject,
} from '@unseenco/backstage/studio/utils/createdObjects'
import {isObjectOverriddenInVariant} from '@unseenco/backstage/studio/utils/variantObjectOverrides'
import {uniq} from 'lodash-es'
import {prism} from '@unseenco/backstage/dataverse'
import {getMultiSelection} from './outlineMultiSelect'
import type {ObjectRow} from './outlineMultiSelect'

const isOverridden = (object: SheetObject, variant: SequenceVariantId) =>
  isObjectOverriddenInVariant(
    object.sheet.address,
    variant,
    object.address.objectKey,
  )

/** The variants that every one of the objects' sheets has. */
const getCommonVariants = (objects: SheetObject[]): SequenceVariantId[] => {
  const [first, ...others] = uniq(objects.map(({sheet}) => sheet)).map(
    (sheet) => sheet.template.getSequenceVariants(),
  )
  return first.filter((variant) => others.every((v) => v.includes(variant)))
}

/**
 * "Override in variant: …" for rows under `default`, "Remove override" for rows
 * under other variants. Reactive.
 */
export function getVariantMenuItems(rows: ObjectRow[]): ContextMenuItem[] {
  const objects = rows.map(({object}) => object)

  const editAndShow = (
    shown: SequenceVariantId,
    edit: (stateEditors: IStateEditors, row: ObjectRow) => void,
  ) =>
    getStudio().transaction(({stateEditors}) => {
      for (const row of rows) {
        edit(stateEditors, row)
        setStudioActiveSequenceVariant(
          row.object.sheet.address,
          shown,
          stateEditors,
        )
      }
      stateEditors.studio.historic.panels.outline.selection.set(objects)
    })

  if (rows.every(({variant}) => variant === DEFAULT_SEQUENCE_VARIANT)) {
    return getCommonVariants(objects)
      .filter(
        (target) =>
          target !== DEFAULT_SEQUENCE_VARIANT &&
          objects.some((object) => !isOverridden(object, target)),
      )
      .map((target) => ({
        type: 'normal',
        label: `Override in variant: ${target}`,
        callback: () => {
          // Read before the transaction, which can run its function twice
          const overridden = objects.filter((o) => isOverridden(o, target))
          editAndShow(target, (stateEditors, {object}) => {
            if (overridden.includes(object)) return
            stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.addVariantObjectOverride(
              {
                ...object.sheet.address,
                variant: target,
                objectKey: object.address.objectKey,
              },
            )
          })
        },
      }))
  }

  const canRemove = rows.every(
    ({object, variant}) =>
      variant !== DEFAULT_SEQUENCE_VARIANT && isOverridden(object, variant),
  )
  if (!canRemove) return []
  return [
    {
      type: 'normal',
      label: rows.length > 1 ? 'Remove overrides' : 'Remove override',
      callback: () =>
        editAndShow(
          DEFAULT_SEQUENCE_VARIANT,
          (stateEditors, {object, variant}) => {
            stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.removeVariantObjectOverride(
              {
                ...object.sheet.address,
                variant,
                objectKey: object.address.objectKey,
              },
            )
          },
        ),
    },
  ]
}

/** "Duplicate" and "Delete", if Studio made every one of them. Reactive. */
export function getCreatedObjectMenuItems(
  objects: SheetObject[],
): ContextMenuItem[] {
  if (!objects.every(isCreatedObject)) return []
  const count = objects.length > 1 ? ` ${objects.length} objects` : ''
  return [
    {
      type: 'normal',
      label: `Duplicate${count}`,
      callback: () => {
        duplicateObjects(objects)
      },
    },
    {
      type: 'normal',
      label: `Delete${count}`,
      danger: true,
      callback: () => deleteObjects(objects.map(({address}) => address)),
    },
  ]
}

/**
 * The menu of several selected objects: only what works for all of them. Each
 * item is one undo step. One prism, as every selected row shows it.
 */
export const selectionMenuItemsD = prism(() =>
  getSelectionMenuItems(getMultiSelection()),
)

function getSelectionMenuItems(objects: SheetObject[]): ContextMenuItem[] {
  if (objects.length === 0) return []
  const rows = objects.map((object) => ({
    object,
    variant: getStudioActiveSequenceVariant(object.sheet.address),
  }))
  const forEachObject =
    (
      edit: (
        stateEditors: IStateEditors,
        object: SheetObject,
        variant: SequenceVariantId,
      ) => void,
    ) =>
    () =>
      getStudio().transaction(({stateEditors}) => {
        for (const {object, variant} of rows)
          edit(stateEditors, object, variant)
      })

  const items: ContextMenuItem[] = []
  if (objects.some(canRevertObject)) {
    items.push({
      type: 'normal',
      label: 'Reset all to saved',
      callback: forEachObject(revertObject),
    })
  }
  if (rows.some(({object, variant}) => canResetObject(object, variant))) {
    items.push({
      type: 'normal',
      label: 'Reset all to default',
      callback: forEachObject(resetObject),
    })
  }
  items.push(
    ...getPasteMenuItems(objects),
    ...getVariantMenuItems(rows),
    ...getCreatedObjectMenuItems(objects),
  )
  return items
}
