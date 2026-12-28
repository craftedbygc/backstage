import {
  getPathSampler,
  rotationOf,
} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  isPathValue,
  toPathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import type {
  PathInput,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import {InvalidArgumentError} from '@unseenco/backstage-shared/utils/errors'

/** Options for {@link samplePath}. */
export type SamplePathOptions = {
  /**
   * Cameras look along -z, other objects have their front at +z. `true` when
   * left out.
   */
  isCamera?: boolean
  /**
   * Where an object is that the path looks at, by its key. Without it, the path
   * looks ahead instead.
   */
  positionOf?: (
    objectKey: string,
  ) => {x: number; y: number; z: number} | undefined
}

/** Where something is on a path. The rotation is in radians, in the order `XYZ`. */
export type PathSample = {
  position: {x: number; y: number; z: number}
  rotation: {x: number; y: number; z: number}
}

const valuesOfInputs = new WeakMap<object, PathValue>()

function valueOf(path: PathValue | PathInput): PathValue {
  if (isPathValue(path)) return path
  let value = valuesOfInputs.get(path)
  if (!value) {
    value = toPathValue(path)
    if (!value) {
      throw new InvalidArgumentError(
        `samplePath() needs a path with at least two points, such as the value of a types.path() prop.`,
      )
    }
    valuesOfInputs.set(path, value)
  }
  return value
}

/**
 * Where something is on a path, and which way it is turned. Animation clips do
 * this for you: use it to move something along a path from code.
 *
 * **Docs: https://backstage.unseen.co/docs/guide/build/camera-paths#without-a-clip**
 *
 * @param path - The value of a `types.path()` prop
 * @param time - From 0 (the start) to 1 (the end)
 *
 * @example
 * ```ts
 * const {position, rotation} = samplePath(fly.value.path, progress)
 * camera.position.copy(position)
 * camera.rotation.set(rotation.x, rotation.y, rotation.z)
 * ```
 */
export function samplePath(
  path: PathValue | PathInput,
  time: number,
  {isCamera = true, positionOf}: SamplePathOptions = {},
): PathSample {
  const sampler = getPathSampler(valueOf(path))
  const t = Math.min(1, Math.max(0, time))
  const [x, y, z] = sampler.positionAt(t)
  const direction = sampler.lookAt(t, (key) => {
    const place = positionOf?.(key)
    return place && [place.x, place.y, place.z]
  })
  const [rx, ry, rz] = rotationOf(direction, isCamera)
  return {position: {x, y, z}, rotation: {x: rx, y: ry, z: rz}}
}
