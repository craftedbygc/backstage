import {KeyframedTrackReader} from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {isBasicKeyframedTrack} from '@unseenco/backstage-shared/sequence/trackData'
import {getSequenceStateFromSheet} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  Keyframe,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {ValidSequenceTracks} from './validSequenceTracks'

type ISheetState = SheetState_Historic | undefined

/** One sequenced prop. */
type ITrackNode = {
  children: undefined
  track: ValidSequenceTracks[number]
  keyframes: Keyframe[] | undefined
  reader: KeyframedTrackReader
}

/** A compound with sequenced props in it. */
type IMapNode = {
  keys: string[]
  children: Array<IMapNode | ITrackNode>
  /** The values that `last` was made of. */
  values: Array<SerializableValue | undefined>
  base: SerializableMap | undefined
  last: SerializableMap | undefined
}

export type ITracksReader = {
  /** Looks up the keyframes. Returns whether any of them changed since the last time. */
  update: (sheetState: ISheetState) => boolean
  /** Puts the values at `position` over `base`. */
  read: (position: number, base: SerializableMap) => SerializableMap
}

const createMapNode = (): IMapNode => ({
  keys: [],
  children: [],
  values: [],
  base: undefined,
  last: undefined,
})

/**
 * Creates a reader of all the given tracks of an object. It returns the same object as the last time if nothing changed,
 * and makes one new object per changed compound if something did.
 */
export default function createTracksReader(
  objectKey: ObjectAddressKey,
  config: PropTypeConfig,
  tracks: ValidSequenceTracks,
): ITracksReader {
  const root = createMapNode()
  const trackNodes: ITrackNode[] = []

  for (const track of tracks) {
    const path = track.pathToProp.map(String)
    let parent = root
    for (let i = 0; i < path.length; i++) {
      const index = parent.keys.indexOf(path[i])
      if (i < path.length - 1) {
        if (index === -1) {
          parent.keys.push(path[i])
          const child = createMapNode()
          parent.children.push(child)
          parent.values.push(undefined)
          parent = child
        } else {
          parent = parent.children[index] as IMapNode
        }
      } else {
        const node: ITrackNode = {
          children: undefined,
          track,
          keyframes: undefined,
          reader: new KeyframedTrackReader(
            getPropConfigByPath(config, track.pathToProp)!,
          ),
        }
        trackNodes.push(node)
        parent.keys.push(path[i])
        parent.children.push(node)
        parent.values.push(undefined)
      }
    }
  }

  let lastSheetState: ISheetState
  return {
    update(sheetState) {
      if (sheetState === lastSheetState) return false
      lastSheetState = sheetState
      let hasChanged = false
      for (const node of trackNodes) {
        const track = getSequenceStateFromSheet(
          sheetState,
          node.track.trackVariant,
        )?.tracksByObject[objectKey]?.trackData[node.track.trackId]
        const keyframes =
          track && isBasicKeyframedTrack(track) ? track.keyframes : undefined
        if (keyframes !== node.keyframes) {
          node.keyframes = keyframes
          hasChanged = true
        }
      }
      return hasChanged
    },
    read: (position, base) => readMap(root, position, base),
  }
}

function readMap(
  node: IMapNode,
  position: number,
  base: SerializableMap | undefined,
): SerializableMap {
  const {children, keys, values} = node
  let changed = node.last === undefined || node.base !== base

  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    const value =
      child.children === undefined
        ? child.reader.read(child.keyframes, position)
        : readMap(child, position, base?.[keys[i]] as SerializableMap)
    if (value !== values[i]) {
      values[i] = value
      changed = true
    }
  }
  if (!changed) return node.last!

  const next: SerializableMap = {...base}
  for (let i = 0; i < keys.length; i++) {
    if (values[i] !== undefined) next[keys[i]] = values[i]
  }
  node.base = base
  return (node.last = next)
}
