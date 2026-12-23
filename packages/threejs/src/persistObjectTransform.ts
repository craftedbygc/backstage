import type {ISheetObject} from '@unseenco/backstage'
import type {Object3D} from 'three'
import type {
  StudioLike,
  StudioScrubLike,
  StudioTransactionAPI,
} from './persistence'

type TransformPropsPointer = {
  position?: {x: unknown; y: unknown; z: unknown}
  rotation?: {x: unknown; y: unknown; z: unknown}
  scale?: {x: unknown; y: unknown; z: unknown}
}

export function sheetObjectHasTransformProps(
  sheetObject: ISheetObject,
): boolean {
  const value = sheetObject.value as {transform?: TransformPropsPointer}
  const transform = value.transform
  if (!transform || typeof transform !== 'object') return false
  return Boolean(transform.position || transform.rotation || transform.scale)
}

function getTransformPropsPointer(
  sheetObject: ISheetObject,
): TransformPropsPointer | undefined {
  return (sheetObject.props as {transform?: TransformPropsPointer}).transform
}

const CHANGE_TOLERANCE = 1e-10

type Axes = 'x' | 'y' | 'z'
export type TransformSnapshot = {
  position: Record<Axes, number>
  rotation: Record<Axes, number>
  scale: Record<Axes, number>
}
export type ChangedComponents = {
  [K in keyof TransformSnapshot]?: Partial<Record<Axes, number>>
}

const GROUPS = ['position', 'rotation', 'scale'] as const
const AXES = ['x', 'y', 'z'] as const

export function snapshotTransform(object3d: Object3D): TransformSnapshot {
  const read = (v: {x: number; y: number; z: number}) => ({
    x: v.x,
    y: v.y,
    z: v.z,
  })
  return {
    position: read(object3d.position),
    rotation: read(object3d.rotation),
    scale: read(object3d.scale),
  }
}

/** Components of the object's transform that differ from `snapshot`. */
export function getChangedComponents(
  snapshot: TransformSnapshot,
  object3d: Object3D,
  tolerance = CHANGE_TOLERANCE,
): ChangedComponents {
  const changed: ChangedComponents = {}
  for (const group of GROUPS) {
    for (const axis of AXES) {
      const value = object3d[group][axis]
      if (Math.abs(value - snapshot[group][axis]) > tolerance) {
        ;(changed[group] ??= {})[axis] = value
      }
    }
  }
  return changed
}

function writeChangedComponents(
  api: StudioTransactionAPI,
  sheetObject: ISheetObject,
  changed: ChangedComponents,
): boolean {
  const transformProps = getTransformPropsPointer(sheetObject)
  const transformValue = (
    sheetObject.value as {transform?: TransformPropsPointer}
  ).transform
  if (!transformProps || !transformValue) return false

  let wrote = false
  for (const group of GROUPS) {
    const pointer = transformProps[group]
    if (!transformValue[group] || !pointer) continue
    for (const axis of AXES) {
      const value = changed[group]?.[axis]
      if (value === undefined) continue
      api.set(pointer[axis], value)
      wrote = true
    }
  }
  return wrote
}

/**
 * Puts back what the sheet object didn't take, such as a move of an object whose
 * position an animation clip sets. Nothing else would: its value didn't change.
 */
export function syncChangedComponents(
  sheetObject: Pick<ISheetObject, 'value'>,
  object3d: Object3D,
  changed: ChangedComponents,
): void {
  const {transform} = sheetObject.value as {
    transform?: Partial<TransformSnapshot>
  }
  for (const group of GROUPS) {
    for (const axis of AXES) {
      const value = transform?.[group]?.[axis]
      if (changed[group]?.[axis] !== undefined && typeof value === 'number') {
        object3d[group][axis] = value
      }
    }
  }
}

export type ObjectTransformScrub = {
  /** Start a drag; only components that change from `object3d`'s current transform are written. */
  begin(object3d?: Object3D): void
  capture(sheetObject: ISheetObject, object3d: Object3D): void
  end(commit: boolean): void
}

export function createObjectTransformScrub(
  studio: StudioLike,
): ObjectTransformScrub {
  let scrub: StudioScrubLike | null = null
  let hasCaptured = false
  let snapshot: TransformSnapshot | null = null

  const end = (commit: boolean) => {
    if (!scrub) return

    if (commit && hasCaptured) {
      scrub.commit()
    } else {
      scrub.discard()
    }

    scrub = null
    hasCaptured = false
    snapshot = null
  }

  return {
    begin(object3d) {
      end(false)
      scrub = studio.scrub()
      hasCaptured = false
      snapshot = object3d ? snapshotTransform(object3d) : null
    },
    capture(sheetObject, object3d) {
      if (!scrub) return

      const transformProps = getTransformPropsPointer(sheetObject)
      if (!transformProps) return

      snapshot ??= snapshotTransform(object3d)
      const changed = getChangedComponents(snapshot, object3d)
      let wrote = false
      scrub.capture((api) => {
        wrote = writeChangedComponents(api, sheetObject, changed)
      })
      if (wrote) syncChangedComponents(sheetObject, object3d, changed)
      hasCaptured ||= wrote
    },
    end,
  }
}
