import type {Object3D} from 'three'
import {eulerProps} from './angleProps'
import {assignComponents} from './changedValues'

type PartialVector = {x?: number; y?: number; z?: number}

/** Only what changed is there, down to one component of a vector. */
export type TransformValues = {
  visible?: boolean
  transform?: {
    position?: PartialVector
    rotation?: PartialVector
    scale?: PartialVector
  }
}

export type TransformConfig = {
  visible?: unknown
  transform?: Record<string, unknown>
}

export type TransformApplier = (
  object: Object3D,
  values: TransformValues,
) => void

export type BuildTransformPropsOptions = {
  exclude?: string[]
}

export function buildTransformProps(
  object: Object3D,
  options: BuildTransformPropsOptions = {},
): {
  config: TransformConfig
  applier: TransformApplier
} {
  const exclude = options.exclude ?? []
  const trackPosition = !exclude.includes('position')
  const trackRotation = !exclude.includes('rotation')
  const trackScale = !exclude.includes('scale')
  const trackVisible = !exclude.includes('visible')

  const config: TransformConfig = {}

  if (trackVisible) {
    config.visible = object.visible
  }

  const transform: Record<string, unknown> = {}

  if (trackPosition) {
    transform.position = {
      x: object.position.x,
      y: object.position.y,
      z: object.position.z,
    }
  }

  if (trackRotation) {
    transform.rotation = eulerProps(object.rotation)
  }

  if (trackScale) {
    transform.scale = {
      x: object.scale.x,
      y: object.scale.y,
      z: object.scale.z,
    }
  }

  if (Object.keys(transform).length > 0) {
    config.transform = transform
  }

  const applier: TransformApplier = (target, values) => {
    let transformed = false

    if (trackVisible && values.visible !== undefined) {
      target.visible = values.visible
    }

    if (trackPosition && values.transform?.position) {
      assignComponents(target.position, values.transform.position)
      transformed = true
    }

    if (trackRotation && values.transform?.rotation) {
      assignComponents(target.rotation, values.transform.rotation)
      transformed = true
    }

    if (trackScale && values.transform?.scale) {
      assignComponents(target.scale, values.transform.scale)
      transformed = true
    }

    // three only rebuilds the matrix itself while matrixAutoUpdate is on.
    if (transformed && !target.matrixAutoUpdate) {
      target.updateMatrix()
      target.matrixWorldNeedsUpdate = true
    }
  }

  return {config, applier}
}
