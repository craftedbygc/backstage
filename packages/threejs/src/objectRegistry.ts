import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Object3D} from 'three'
import {REGISTERED_OBJECT_FLAG} from './constants'

/**
 * Shared across the runtime and `/extension` bundles via `globalThis`.
 * Each entry is esbuild-bundled separately, so a module-level WeakMap would
 * otherwise be duplicated and selection sync would see an empty registry.
 */
const REGISTRY_KEY = '__unseenco_backstage_threejs_objectRegistry__'
const REGISTRY_LISTENERS_KEY =
  '__unseenco_backstage_threejs_objectRegistryListeners__'

type ObjectRegistryMaps = {
  /** One per sheet. The last one is the current one. */
  objectToSheetObjects: WeakMap<Object3D, readonly ISheetObject[]>
  sheetObjectToObject: WeakMap<ISheetObject, Object3D>
  version: number
}

type RegistryListener = () => void

function getMaps(): ObjectRegistryMaps {
  const store = globalThis as typeof globalThis & {
    [REGISTRY_KEY]?: ObjectRegistryMaps
  }
  let maps = store[REGISTRY_KEY]
  if (!maps) {
    maps = {
      objectToSheetObjects: new WeakMap(),
      sheetObjectToObject: new WeakMap(),
      version: 0,
    }
    store[REGISTRY_KEY] = maps
  }
  return maps
}

function getListeners(): Set<RegistryListener> {
  const store = globalThis as typeof globalThis & {
    [REGISTRY_LISTENERS_KEY]?: Set<RegistryListener>
  }
  let listeners = store[REGISTRY_LISTENERS_KEY]
  if (!listeners) {
    listeners = new Set()
    store[REGISTRY_LISTENERS_KEY] = listeners
  }
  return listeners
}

const NOTIFY_PENDING_KEY =
  '__unseenco_backstage_threejs_objectRegistryNotifyPending__'

/**
 * Coalesced into one microtask: registering n objects in a row would
 * otherwise run every listener (each re-walking the scenes) n times.
 */
function notifyRegistryChange(): void {
  const store = globalThis as typeof globalThis & {
    [NOTIFY_PENDING_KEY]?: boolean
  }
  if (store[NOTIFY_PENDING_KEY]) return
  store[NOTIFY_PENDING_KEY] = true
  void Promise.resolve().then(() => {
    store[NOTIFY_PENDING_KEY] = false
    for (const listener of [...getListeners()]) {
      listener()
    }
  })
}

/**
 * Subscribe to object registry add/remove. Used by the Studio extension to
 * re-sync outline visibility when objects are auto-added after init.
 */
export function onObjectRegistryChange(listener: RegistryListener): () => void {
  const listeners = getListeners()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Goes up whenever a link is added or removed, at once. */
export const getRegistryVersion = (): number => getMaps().version

/** Tells the sheets of an app apart, instances of one sheet included. */
export function sheetKeyOf(sheet: ISheet): string {
  const {projectId, sheetId, sheetInstanceId} = sheet.address
  return JSON.stringify([projectId, sheetId, sheetInstanceId])
}

export function registerObjectLink(
  object3d: Object3D,
  sheetObject: ISheetObject,
): void {
  const maps = getMaps()
  const others = getSheetObjectsForObject3D(object3d).filter(
    (other) => other !== sheetObject,
  )
  maps.objectToSheetObjects.set(object3d, [...others, sheetObject])
  maps.sheetObjectToObject.set(sheetObject, object3d)
  maps.version++
  object3d.userData[REGISTERED_OBJECT_FLAG] = true
  notifyRegistryChange()
}

export function unregisterObjectLink(
  object3d: Object3D,
  sheetObject: ISheetObject,
): void {
  const maps = getMaps()
  // Another object can have taken over its key.
  if (maps.sheetObjectToObject.get(sheetObject) === object3d) {
    maps.sheetObjectToObject.delete(sheetObject)
  }
  const left = getSheetObjectsForObject3D(object3d).filter(
    (other) => other !== sheetObject,
  )
  if (left.length > 0) {
    maps.objectToSheetObjects.set(object3d, left)
  } else {
    maps.objectToSheetObjects.delete(object3d)
    delete object3d.userData[REGISTERED_OBJECT_FLAG]
  }
  maps.version++
  notifyRegistryChange()
}

/** Every sheet object an object is registered as, on any sheet. */
export function getSheetObjectsForObject3D(
  object3d: Object3D,
): readonly ISheetObject[] {
  return getMaps().objectToSheetObjects.get(object3d) ?? []
}

/**
 * The sheet object an object is registered as. On several sheets, the one of
 * the scene that is showing, or else the last one registered.
 */
export function getSheetObjectForObject3D(
  object3d: Object3D,
): ISheetObject | undefined {
  const all = getSheetObjectsForObject3D(object3d)
  return all[all.length - 1]
}

/** Makes one of `candidates` the current one, unless one already is. */
export function setCurrentSheetObject(
  object3d: Object3D,
  candidates: readonly ISheetObject[],
): void {
  const all = getSheetObjectsForObject3D(object3d)
  if (candidates.includes(all[all.length - 1])) return
  const next = [...all].reverse().find((o) => candidates.includes(o))
  if (!next) return
  getMaps().objectToSheetObjects.set(object3d, [
    ...all.filter((o) => o !== next),
    next,
  ])
}

export function getObject3DForSheetObject(
  sheetObject: ISheetObject,
): Object3D | undefined {
  return getMaps().sheetObjectToObject.get(sheetObject)
}

export function resolveRegisteredAncestor(
  object: Object3D,
): {object3d: Object3D; sheetObject: ISheetObject} | undefined {
  let current: Object3D | null = object
  while (current) {
    const sheetObject = getSheetObjectForObject3D(current)
    if (sheetObject) {
      return {object3d: current, sheetObject}
    }
    current = current.parent
  }
  return undefined
}

export function isRegisteredObject(object: Object3D): boolean {
  return object.userData[REGISTERED_OBJECT_FLAG] === true
}
