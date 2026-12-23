import type {ISheet} from '@unseenco/backstage'
import type {SheetAddress} from '@unseenco/backstage-shared/utils/addresses'
import {unregisterAnimationOnSheet} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'

/**
 * Removes an automatic registration completely: the registry entry and the
 * outline object made for it. Clips placed from it stay in the project state.
 *
 * @param internalSheet - `privateAPI(sheet)`
 */
export function removeAutoRegisteredObject(
  sheet: ISheet,
  internalSheet: {address: SheetAddress; getObject(key: never): unknown},
  id: string,
  objectKey: string,
): void {
  unregisterAnimationOnSheet(internalSheet.address, id)
  if (internalSheet.getObject(objectKey as never)) sheet.detachObject(objectKey)
}
