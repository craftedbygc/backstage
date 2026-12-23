import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Object3D} from 'three'
import {autoAddObject} from './autoAddObject'
import type {AutoAddObjectOptions} from './autoAddObject'
import {detachSheetObjectIfAttached} from './detachAutoAdded'
import {isUnderHelperObject} from './debugObjects'
import {
  getSheetObjectForObject3D,
  getSheetObjectsForObject3D,
  sheetKeyOf,
} from './objectRegistry'
import type {PropPathInput} from './config'

/** Options for {@link autoAddObjects}. */
export type AutoAddObjectsOptions = {
  /** Prefix for every object key, e.g. `'Level 1 / '`. */
  namespace?: string
  /** Return `false` to skip an object (its children are still visited). */
  filter?: (object: Object3D) => boolean
  /**
   * Per-object {@link AutoAddObjectOptions}, or `false` to skip the object.
   * An `objectKey` returned here replaces the generated key.
   */
  getOptions?: (object: Object3D) => AutoAddObjectOptions | false
  /** Register `root` itself. Default: `false` for a `Scene`, `true` otherwise. */
  includeRoot?: boolean
  /**
   * Shares every object's values with the object of the same key on other
   * sheets, but for the `local` props. This also adds objects that another
   * sheet has already, for a model that moves between scenes. A `shared` from
   * `getOptions` wins.
   */
  shared?: boolean | {local?: PropPathInput}
}

/** What {@link autoAddObjects} registered. */
export type AutoAddObjectsResult = {
  /** Every registered object, including ones that were registered already. */
  objects: Map<Object3D, ISheetObject>
  /** Detaches the sheet objects this call created. */
  detach(): void
}

type Flagged = Record<string, unknown>

const flag = (object: Object3D, name: string) =>
  (object as unknown as Flagged)[name] === true

function isDefaultRegistrable(object: Object3D): boolean {
  return (
    flag(object, 'isMesh') ||
    flag(object, 'isLine') ||
    flag(object, 'isPoints') ||
    flag(object, 'isSprite') ||
    flag(object, 'isLight') ||
    flag(object, 'isCamera') ||
    // Groups and empties only when they are named.
    object.name.trim() !== ''
  )
}

const cleanSegment = (text: string) => text.replace(/\//g, '-').trim()

function segmentOf(object: Object3D): string {
  return cleanSegment(object.name) || object.type || 'Object3D'
}

/**
 * Registers a whole subtree on a Backstage sheet, so one call covers a model
 * or a scene.
 *
 * By default it registers meshes, lines, points, sprites, lights, cameras and
 * named groups, and skips helpers, bones and light targets. Keys are the
 * names of the named ancestors below the root plus the object's own name (or
 * type), joined with `' / '`, so Studio shows the hierarchy as folders.
 * Repeated keys get ` 2`, ` 3`, … in traversal order. Objects that were
 * registered already are kept as they are, on another sheet too unless
 * `shared` is set.
 *
 * @param root - Scene, model or group to walk
 * @param sheet - Backstage sheet that owns the new objects
 * @param options - Namespace, filter, per-object options
 * @returns The registered objects and a `detach()` for the ones created here
 *
 * @example
 * ```ts
 * const gltf = await loader.loadAsync('/car.glb')
 * scene.add(gltf.scene)
 * const {objects, detach} = autoAddObjects(gltf.scene, sheet, {
 *   namespace: 'Car / ',
 *   filter: (object) => object.name !== 'Shadow',
 * })
 * ```
 */
export function autoAddObjects(
  root: Object3D,
  sheet: ISheet,
  options: AutoAddObjectsOptions = {},
): AutoAddObjectsResult {
  if (!root) {
    throw new Error('autoAddObjects() requires a Three.js Object3D.')
  }

  if (!sheet) {
    throw new Error('autoAddObjects() requires a Backstage sheet.')
  }

  const includeRoot = options.includeRoot ?? !flag(root, 'isScene')
  const objects = new Map<Object3D, ISheetObject>()
  const created: ISheetObject[] = []
  const usedKeys = new Map<string, number>()

  const lightTargets = new Set<Object3D>()
  root.traverse((object) => {
    const target = (object as unknown as {target?: unknown}).target
    if (
      flag(object, 'isLight') &&
      target &&
      (target as Flagged).isObject3D === true
    ) {
      lightTargets.add(target as Object3D)
    }
  })

  const uniqueKey = (key: string) => {
    const count = (usedKeys.get(key) ?? 0) + 1
    usedKeys.set(key, count)
    return count === 1 ? key : `${key} ${count}`
  }

  const keyFor = (object: Object3D) => {
    const segments: string[] = []
    let current: Object3D | null = object.parent
    while (current && current !== root) {
      if (current.name.trim()) segments.unshift(cleanSegment(current.name))
      current = current.parent
    }
    if (includeRoot && object !== root) segments.unshift(segmentOf(root))
    segments.push(segmentOf(object))
    return segments.join(' / ')
  }

  root.traverse((object) => {
    if (object === root && !includeRoot) return
    if (isUnderHelperObject(object)) return
    if (flag(object, 'isBone') || lightTargets.has(object)) return
    if (options.filter && !options.filter(object)) return

    const registered = options.shared
      ? getSheetObjectsForObject3D(object).find(
          (o) => sheetKeyOf(o.sheet) === sheetKeyOf(sheet),
        )
      : getSheetObjectForObject3D(object)
    if (registered) {
      objects.set(object, registered)
      return
    }

    if (object !== root && !isDefaultRegistrable(object)) return

    let objectOptions: AutoAddObjectOptions = {}
    if (options.getOptions) {
      const custom = options.getOptions(object)
      if (custom === false) return
      objectOptions = custom
    }

    const sheetObject = autoAddObject(object, sheet, {
      shared: options.shared,
      ...objectOptions,
      namespace: objectOptions.namespace ?? options.namespace,
      objectKey: objectOptions.objectKey ?? uniqueKey(keyFor(object)),
    })
    objects.set(object, sheetObject)
    created.push(sheetObject)
  })

  return {
    objects,
    detach() {
      for (const sheetObject of created) {
        detachSheetObjectIfAttached(sheetObject)
      }
    },
  }
}
