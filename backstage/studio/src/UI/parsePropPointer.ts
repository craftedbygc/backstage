import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'

/** @throws If the pointer isn't to a prop of an object. */
export function parsePropPointer(pointer: unknown) {
  let parts: undefined | ReturnType<typeof getPointerParts>
  try {
    parts = getPointerParts(pointer as Pointer<$FixMe>)
  } catch {}
  if (!parts || !isSheetObject(parts.root)) {
    throw new Error(
      'studio.ui.renderProp() needs a pointer to a prop, like `obj.props.position`.',
    )
  }
  const obj = parts.root as SheetObject
  if (!getPropConfigByPath(obj.template.staticConfig, parts.path)) {
    throw new Error(
      `studio.ui.renderProp(): object "${obj.address.objectKey}" has no prop at ${JSON.stringify(parts.path)}.`,
    )
  }
  return {obj, path: parts.path}
}
