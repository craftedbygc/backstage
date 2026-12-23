import type {Object3D} from 'three'
import {EXTENSION_ID} from './constants'

/** Structural subset of `Object3D` so this module needs no three.js import. */
type DebugObjectLike = {
  type?: string
  parent?: DebugObjectLike | null
  userData: Record<string, unknown>
}

export const DEVTOOLS_OBJECT_FLAG = `${EXTENSION_ID}:devtoolsObject`

/** True for objects the devtools (or three's own helper classes) put in a scene. */
export function isHelperObject(object: DebugObjectLike): boolean {
  const flags = object as {
    isTransformControls?: boolean
    isTransformControlsRoot?: boolean
    isTransformControlsGizmo?: boolean
    isTransformControlsPlane?: boolean
  }
  return (
    object.userData[DEVTOOLS_OBJECT_FLAG] === true ||
    (typeof object.type === 'string' && object.type.endsWith('Helper')) ||
    flags.isTransformControls === true ||
    flags.isTransformControlsRoot === true ||
    flags.isTransformControlsGizmo === true ||
    flags.isTransformControlsPlane === true
  )
}

export function isUnderHelperObject(object: DebugObjectLike): boolean {
  let current: DebugObjectLike | null | undefined = object
  while (current) {
    if (isHelperObject(current)) return true
    current = current.parent
  }
  return false
}

export function markDevtoolsObject<T extends DebugObjectLike>(object: T): T {
  object.userData[DEVTOOLS_OBJECT_FLAG] = true
  return object
}

type MaterialLike = {allowOverride?: boolean}

/**
 * Stop `scene.overrideMaterial` (view modes) from replacing the materials of
 * devtools objects. `allowOverride` only exists on newer three versions.
 */
export function excludeFromMaterialOverride(root: Object3D): void {
  root.traverse((object) => {
    const material = (object as {material?: unknown}).material
    const materials = (
      Array.isArray(material) ? material : [material]
    ) as Array<MaterialLike | undefined>
    for (const entry of materials) {
      if (entry && 'allowOverride' in entry) entry.allowOverride = false
    }
  })
}
