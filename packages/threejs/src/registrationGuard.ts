import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Object3D} from 'three'
import {getObject3DForSheetObject} from './objectRegistry'

/** Sheet objects made by the `autoAdd*` helpers, so their keys can be reused. */
const createdByHelpers = new WeakSet<ISheetObject>()

function getObjectByKey(sheet: ISheet, objectKey: string) {
  return sheet
    .getObjects()
    .find((candidate) => candidate.address.objectKey === objectKey)
}

/**
 * `sheet.object()` for the `autoAdd*` helpers. A key that one of the helpers
 * created earlier is reconfigured instead of throwing, so rebuilding a scene
 * (hot reload, remounting a component) works without detaching first. A key
 * the app created itself keeps Backstage's own "called twice" error.
 */
export function createHelperSheetObject(
  sheet: ISheet,
  objectKey: string,
  config: Record<string, unknown>,
  options: Parameters<ISheet['object']>[2],
): ISheetObject {
  const existing = getObjectByKey(sheet, objectKey)
  const sheetObject = sheet.object(
    objectKey,
    config as Parameters<ISheet['object']>[1],
    existing && createdByHelpers.has(existing)
      ? {...options, reconfigure: true}
      : options,
  )
  createdByHelpers.add(sheetObject)
  return sheetObject
}

/** Identifies a sheet object by where it is, whether or not it exists yet. */
export function sheetObjectId(sheet: ISheet, objectKey: string): string {
  const {projectId, sheetId, sheetInstanceId} = sheet.address
  return JSON.stringify([projectId, sheetId, sheetInstanceId, objectKey])
}

const warnedKeys = new WeakMap<object, Set<string>>()

/**
 * Handles registering an object under a key that is already taken on the sheet.
 *
 * - Same Object3D (hot reload, React strict mode): returns the existing sheet
 *   object, so the caller does nothing else.
 * - A different Object3D: warns once per key, then returns undefined so the
 *   caller registers it on the same key (both objects then follow it).
 */
export function findExistingRegistration(
  object: Object3D,
  sheet: ISheet,
  objectKey: string,
): ISheetObject | undefined {
  const sameKey = getObjectByKey(sheet, objectKey)
  if (!sameKey) return undefined

  const linked = getObject3DForSheetObject(sameKey)
  if (linked === object) return sameKey

  if (linked) {
    let warned = warnedKeys.get(sheet)
    if (!warned) {
      warned = new Set()
      warnedKeys.set(sheet, warned)
    }
    if (!warned.has(objectKey)) {
      warned.add(objectKey)
      console.warn(
        `[backstage-threejs] "${objectKey}" is already linked to a different Three.js object on this sheet. ` +
          `Give the objects different names or pass an objectKey so each gets its own Backstage object. ` +
          `If you rebuilt the scene, call detachAutoAdded(oldRoot) before adding the new one.`,
      )
    }
  }
  return undefined
}
