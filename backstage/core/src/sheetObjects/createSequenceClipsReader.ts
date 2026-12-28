import createSequenceClipPlayer, {
  getReplacingClip,
  readAddedByClips,
} from '@unseenco/backstage-shared/sequence/createSequenceClipPlayer'
import type {
  SequenceClip,
  SequenceClipSourceTrack,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {PathToPlay} from '@unseenco/backstage-shared/sequence/pathOnObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from './SheetObject'
import createTreeReader from './createTreeReader'

export type IClipsReader = (
  position: number,
  /** The values of the object's own keyframes. */
  own: SerializableMap,
  /** All its values without the clips. */
  base: SerializableMap,
) => SerializableMap

/**
 * Creates a function that reads what an object's clips do to its props. See
 * {@link createSequenceClipPlayer} for the rules.
 *
 * @returns `undefined` when no clip has a source with a prop the object has too.
 */
export default function createSequenceClipsReader(
  obj: SheetObject,
  config: PropTypeConfig,
  clips: ReadonlyArray<SequenceClip>,
  sources: ReadonlyArray<ReadonlyArray<SequenceClipSourceTrack>>,
  paths: ReadonlyArray<PathToPlay | undefined>,
): IClipsReader | undefined {
  const player = createSequenceClipPlayer(
    config,
    clips,
    sources,
    (path) => obj.template.isNonSequencablePropPath(path),
    paths,
  )
  if (!player) return undefined

  const readProps = createTreeReader(
    [...player.props.values()].map((prop) => ({
      path: prop.path,
      read: (own: SerializableMap, base: SerializableMap) => {
        const replacing =
          prop.replace.length > 0 &&
          getReplacingClip(prop, getDeep(own, prop.path) !== undefined)
        const value = replacing ? replacing.read() : getDeep(base, prop.path)
        return prop.add.length > 0 && typeof value === 'number'
          ? value + readAddedByClips(prop)
          : (value as SerializableValue)
      },
    })),
  )

  return (position, own, base) => {
    player.seek(position)
    return readProps(own, base)
  }
}
