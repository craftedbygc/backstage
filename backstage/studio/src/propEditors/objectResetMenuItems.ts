import {val} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {resetPropToDefault} from '@unseenco/backstage/studio/utils/sharedProps'
import {getEditableLeafPaths} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {getSharedMenuItems} from './sharedMenuItems'
import {
  compoundCanRevertToSavedState,
  revertPropToSavedState,
} from './revertPropToSavedState'

const hasKeys = (o: unknown): boolean =>
  typeof o === 'object' && o !== null && Object.keys(o).length > 0

/**
 * "Reset all to default" / "Reset all to saved" for a whole object, and the
 * items that share its values or stop sharing them, mirroring
 * the root-compound context menu of the details panel
 * (see `useEditingToolsForCompoundProp`). Each action is one transaction (one
 * undo step). An item is omitted when it would be a no-op.
 *
 * Call inside a prism so it re-evaluates when the object's state changes.
 */
export function getObjectResetMenuItems(
  obj: SheetObject,
  variant: SequenceVariantId,
): ContextMenuItem[] {
  // GSAP proxy objects are read-only in the studio.
  if (isGsapSheetObjectKey(obj.address.objectKey)) return []

  const propConfig = val(obj.template.configPointer)
  if (!propConfig) return []

  const items: ContextMenuItem[] = []

  const hasOverrides =
    hasKeys(val(obj.template.getStaticButNotSequencedOverrides(variant))) ||
    hasKeys(val(obj.template.getMapOfValidSequenceTracks_forStudio(variant)))
  const canReset =
    hasOverrides &&
    getEditableLeafPaths(obj, propConfig, [], variant).length > 0

  if (compoundCanRevertToSavedState(obj, [], propConfig)) {
    items.push({
      type: 'normal',
      label: 'Reset all to saved',
      callback: () => {
        getStudio()!.transaction(({stateEditors}) => {
          for (const {path, conf} of iteratePropType(propConfig, [])) {
            if (isPropConfigComposite(conf)) continue
            revertPropToSavedState(stateEditors, obj, path, conf, {
              sequenceVariant: variant,
            })
          }
        })
      },
    })
  }

  if (canReset) {
    items.push({
      type: 'normal',
      label: 'Reset all to default',
      callback: () => {
        getStudio()!.transaction(({stateEditors}) => {
          for (const path of getEditableLeafPaths(
            obj,
            propConfig,
            [],
            variant,
          )) {
            resetPropToDefault(stateEditors, obj, path, variant)
          }
        })
      },
    })
  }

  items.push(...getSharedMenuItems(obj, propConfig, [], variant))

  return items
}
