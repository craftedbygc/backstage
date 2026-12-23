import {val} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {
  dropValuesOnThisSheet,
  getSharedLeafPaths,
  getSharedPropLayer,
  getTemplatesSharing,
  isOverriddenElsewhere,
  overrideOnThisSheet,
  shareValuesOnEverySheet,
} from '@unseenco/backstage/studio/utils/sharedProps'
import {getEditableLeafPaths} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import isEqual from 'lodash-es/isEqual'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'

function getState(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  path: PathToProp,
  variant: SequenceVariantId,
) {
  const editable = getEditableLeafPaths(obj, propConfig, path, variant)
  const leaves = getSharedLeafPaths(obj, propConfig, path, variant).filter(
    (leaf) => editable.some((other) => isEqual(leaf, other)),
  )
  const following: PathToProp[] = []
  const overridden: PathToProp[] = []
  if (leaves.length === 0) {
    return {leaves, following, overridden, canShareEverywhere: false}
  }

  const sheetsById = val(obj.template.project.pointers.historic.sheetsById)
  for (const leaf of leaves) {
    const layer = getSharedPropLayer(obj, leaf, sheetsById, variant)
    ;(layer === 'shared' ? following : overridden).push(leaf)
  }
  const canShareEverywhere =
    overridden.length > 0 ||
    getTemplatesSharing(obj.template).some(
      (t) =>
        t !== obj.template &&
        following.some((leaf) => isOverriddenElsewhere(t, leaf, sheetsById)),
    )
  return {leaves, following, overridden, canShareEverywhere}
}

/**
 * The menu items that move a shared object's values between this sheet and
 * every sheet, for the prop at `path` and all the props in it. Animated and
 * local props are left out, and props that a clip drives. Empty when nothing there is shared.
 *
 * Call inside a prism so it re-evaluates when the object's state changes.
 */
export function getSharedMenuItems(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  path: PathToProp,
  variant: SequenceVariantId,
): ContextMenuItem[] {
  const {leaves, following, overridden, canShareEverywhere} = stableVal(
    'sharedMenu',
    () => getState(obj, propConfig, path, variant),
    [obj, propConfig, variant],
  )
  if (leaves.length === 0) return []

  const isWholeObject = path.length === 0
  const isMany = propConfig.type === 'compound'
  const item = (
    label: string,
    paths: PathToProp[],
    edit: (
      stateEditors: IStateEditors,
      obj: SheetObject,
      paths: PathToProp[],
      variant: SequenceVariantId,
    ) => void,
  ): ContextMenuItem => ({
    type: 'normal',
    label,
    callback: () => {
      getStudio().transaction(({stateEditors}) => {
        edit(stateEditors, obj, paths, variant)
      })
    },
  })

  const items: ContextMenuItem[] = []
  if (following.length > 0 && !isWholeObject) {
    items.push(
      item(
        isMany ? 'Override all on this sheet' : 'Override on this sheet',
        following,
        overrideOnThisSheet,
      ),
    )
  }
  if (overridden.length > 0) {
    items.push(
      item(
        isMany ? 'Use shared values' : 'Use shared value',
        overridden,
        dropValuesOnThisSheet,
      ),
    )
  }
  if (canShareEverywhere) {
    items.push(
      item(
        isMany
          ? 'Use these values on every sheet'
          : 'Use this value on every sheet',
        leaves,
        shareValuesOnEverySheet,
      ),
    )
  }
  return items
}
