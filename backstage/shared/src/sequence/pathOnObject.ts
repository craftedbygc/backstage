/**
 * Moving an object along a path: which of its props that sets, and to what. The
 * maths of the path itself is in `../paths`.
 */
import {
  getPropConfigByPath,
  isPropConfSequencable,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  getPathSampler,
  rotationOf,
} from '@unseenco/backstage-shared/paths/createPathSampler'
import type {PathValue, Vec3} from '@unseenco/backstage-shared/paths/pathValue'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'

/** The path a clip plays, as it is now. */
export type PathToPlay = {
  path: PathValue
  /** Where an object that the path looks at is, with the playhead at `position`. */
  positionOf: (objectKey: string, position: number) => Vec3 | undefined
}

/** A number that a path sets on an object. */
export type PathLeaf = {
  path: PathToProp
  encodedPath: PathToProp_Encoded
  of: 'position' | 'rotation'
  /** Its place in `[x, y, z]`. */
  axis: 0 | 1 | 2
}

const AXES = ['x', 'y', 'z']
/** Where objects have their position: as the Three.js helpers name it, or by hand. */
const POSITIONS: PathToProp[] = [['transform', 'position'], ['position'], []]
const ROTATIONS: PathToProp[] = [['transform', 'rotation'], ['rotation']]
/** Only cameras have these. */
const LENS_PROPS = ['focalLength', 'fov', 'near']

/** The numbers that a path sets on an object with this config. Empty when it has no position. */
export function listPathLeaves(
  config: PropTypeConfig,
  isSkippedPath: (path: PathToProp) => boolean = () => false,
): PathLeaf[] {
  const leavesIn = (
    places: PathToProp[],
    of: PathLeaf['of'],
    isEnough: (leaves: PathLeaf[]) => boolean,
  ) => {
    for (const place of places) {
      const leaves = AXES.flatMap((name, axis): PathLeaf[] => {
        const path = [...place, name]
        const conf = getPropConfigByPath(config, path)
        return conf?.type === 'number' &&
          isPropConfSequencable(conf) &&
          !isSkippedPath(path)
          ? [
              {
                path,
                encodedPath: encodePathToProp(path),
                of,
                axis: axis as PathLeaf['axis'],
              },
            ]
          : []
      })
      if (isEnough(leaves)) return leaves
    }
    return []
  }
  const position = leavesIn(POSITIONS, 'position', (l) => l.length > 1)
  return position.length > 0
    ? [...position, ...leavesIn(ROTATIONS, 'rotation', (l) => l.length > 0)]
    : []
}

/** Whether it looks along -z, as cameras do. The front of anything else is at +z. */
const isCameraConfig = (config: PropTypeConfig) =>
  LENS_PROPS.some((name) => getPropConfigByPath(config, [name]) !== undefined)

/** Where an object with these values is. `undefined` when it has no position. */
export function positionInValues(values: SerializableMap): Vec3 | undefined {
  for (const place of POSITIONS) {
    const position = AXES.map((name) => getDeep(values, [...place, name]))
    // Flat things have no z
    const [x, y, z = 0] = position
    if (
      typeof x === 'number' &&
      typeof y === 'number' &&
      typeof z === 'number'
    ) {
      return [x, y, z]
    }
  }
  return undefined
}

export type PathOnObject = {
  /** Reads a leaf at a time of the path (0 to 1), with the playhead at `position`. */
  read(leaf: PathLeaf, time: number, position: number): number
  /** Forgets the last read, for when what the path looks at may have moved. */
  invalidate(): void
}

export function createPathOnObject(
  config: PropTypeConfig,
  {path, positionOf}: PathToPlay,
): PathOnObject {
  const isCamera = isCameraConfig(config)
  // The numbers of a frame are read one by one
  let lastTime = NaN
  let position: Vec3 | undefined
  let rotation: Vec3 | undefined

  return {
    read({of, axis}, time, playhead) {
      if (time !== lastTime) {
        lastTime = time
        position = rotation = undefined
      }
      const sampler = getPathSampler(path)
      if (of === 'position') {
        return (position ??= sampler.positionAt(time))[axis]
      }
      return (rotation ??= rotationOf(
        sampler.lookAt(time, (key) => positionOf(key, playhead)),
        isCamera,
      ))[axis]
    },
    invalidate() {
      lastTime = NaN
    },
  }
}
