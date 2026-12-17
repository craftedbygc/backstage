import type {ISheetObject} from '@unseenco/backstage'
import type {Object3D} from 'three'
import {getSheetObjectForObject3D} from './objectRegistry'

function isObject3D(value: unknown): value is Object3D {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Object3D).isObject3D === true
  )
}

/** Detach one sheet object if it is still attached to its sheet. */
export function detachSheetObjectIfAttached(sheetObject: ISheetObject): void {
  const {sheet} = sheetObject
  if (!sheet.getObjects().includes(sheetObject)) return
  sheet.detachObject(sheetObject.address.objectKey)
}

/**
 * Remove objects created by `autoAddObject` / `autoAddCamera` /
 * `autoAddMaterial` from their sheets.
 *
 * - An `Object3D` detaches it **and every auto-added descendant** (pass your
 *   scene root on teardown).
 * - A sheet object (the return value of any `autoAdd*` helper) detaches just
 *   that object.
 *
 * Detaching drops the value subscription and registry entries. Shared material
 * objects created by the auto-split (`Shared Materials / …`) are detached once
 * their last mesh is gone; materials you registered with `autoAddMaterial` stay
 * until you detach them. Saved values are kept: auto-adding the same key again
 * restores them. `sheet.detachObject()` and `sheet.unload()` clean up the same
 * way.
 */
export function detachAutoAdded(target: Object3D | ISheetObject): void {
  if (isObject3D(target)) {
    const sheetObjects: ISheetObject[] = []
    target.traverse((child) => {
      const sheetObject = getSheetObjectForObject3D(child)
      if (sheetObject) sheetObjects.push(sheetObject)
    })
    for (const sheetObject of sheetObjects) {
      detachSheetObjectIfAttached(sheetObject)
    }
    return
  }

  detachSheetObjectIfAttached(target)
}
