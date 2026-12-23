import type {Object3D} from 'three'
import {isHelperObject} from './debugObjects'

/*
 * Names an object of a scene for another window with the same page, where the
 * object is another instance. Names and types, not indexes: the windows can
 * load models in a different order, and have different helpers in their scenes.
 */

const labelOf = (object: Object3D) =>
  encodeURIComponent(object.name || object.type)

/** Siblings that look the same, in order. The devtools' own don't count. */
const childrenLabelled = (parent: Object3D, label: string) =>
  parent.children.filter(
    (child) => labelOf(child) === label && !isHelperObject(child),
  )

/** `/` for the scene itself, or null for an object that isn't in it. */
export function getObjectPath(
  scene: Object3D,
  object: Object3D,
): string | null {
  let path = ''
  let current = object
  while (current !== scene) {
    const {parent} = current
    if (!parent) return null
    const label = labelOf(current)
    const index = childrenLabelled(parent, label).indexOf(current)
    if (index < 0) return null
    path = `/${label}:${index}${path}`
    current = parent
  }
  return path || '/'
}

export function findObjectByPath(
  scene: Object3D,
  path: string,
): Object3D | null {
  let current: Object3D | undefined = scene
  for (const segment of path.split('/').filter(Boolean)) {
    const colon = segment.lastIndexOf(':')
    const siblings = childrenLabelled(current, segment.slice(0, colon))
    current = siblings[Number(segment.slice(colon + 1))]
    if (!current) return null
  }
  return current
}
