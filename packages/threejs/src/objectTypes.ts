import type {Material, Object3D} from 'three'

type Flagged = Record<string, unknown>

const OBJECT_TYPE_FLAGS: ReadonlyArray<readonly [string, string]> = [
  ['isInstancedMesh', 'InstancedMesh'],
  ['isBatchedMesh', 'BatchedMesh'],
  ['isSkinnedMesh', 'SkinnedMesh'],
]

/**
 * Human-readable three.js type of an object, e.g. `InstancedMesh`.
 * `object.type` alone says `Mesh` for instanced, batched and skinned meshes,
 * so those are detected by their flags.
 */
export function getObjectTypeLabel(object: Object3D): string {
  for (const [flag, label] of OBJECT_TYPE_FLAGS) {
    if ((object as unknown as Flagged)[flag] === true) return label
  }
  return object.type || 'Object3D'
}

/** `material.type`, or `n materials` for a material array. */
export function getMaterialTypeLabel(material: Material | Material[]): string {
  if (Array.isArray(material)) {
    return `${material.length} materials`
  }
  return material.type || 'Material'
}
