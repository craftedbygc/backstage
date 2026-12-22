import createKeyframedTrackReader from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  Keyframe,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {isBasicKeyframedTrack} from '@unseenco/backstage-shared/sequence/trackData'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type SheetObject from './SheetObject'

type SheetObjectPropsValue = SerializableMap

type ITracks =
  ReturnType<
    SheetObject['template']['getArrayOfValidSequenceTracks']
  > extends Prism<infer V>
    ? V
    : never

type Reader<V> = (
  sheetState: SheetState_Historic | undefined,
  position: number,
) => V

/** Reads several values into an object. Returns the same object as the last time if none of them changed. */
function createMapReader(
  readers: Map<string, Reader<SerializableValue | undefined>>,
): Reader<SheetObjectPropsValue> {
  const entries = [...readers]
  let last: SheetObjectPropsValue | undefined
  return (sheetState, position) => {
    const next: SheetObjectPropsValue = {}
    let changed = !last
    for (const [key, read] of entries) {
      const value = (next[key] = read(sheetState, position))
      if (!changed && value !== last![key]) changed = true
    }
    if (changed) last = next
    return last!
  }
}

function createTrackReader(
  obj: SheetObject,
  config: PropTypeConfig,
  {pathToProp, trackId, trackVariant}: ITracks[number],
): Reader<SerializableValue | undefined> {
  const readKeyframes = createKeyframedTrackReader(
    getPropConfigByPath(config, pathToProp)!,
  )
  let lastSheetState: SheetState_Historic | undefined
  let keyframes: Keyframe[] | undefined

  return (sheetState, position) => {
    if (sheetState !== lastSheetState) {
      lastSheetState = sheetState
      const track = getSequenceStateFromSheet(sheetState, trackVariant)
        ?.tracksByObject[obj.address.objectKey]?.trackData[trackId]
      keyframes =
        track && isBasicKeyframedTrack(track) ? track.keyframes : undefined
    }
    return readKeyframes(keyframes, position)
  }
}

/** Creates a function that reads the values of all the given tracks at once. */
function createTracksReader(
  obj: SheetObject,
  config: PropTypeConfig,
  tracks: ITracks,
): Reader<SheetObjectPropsValue> {
  type Tree = Map<string, Tree | Reader<SerializableValue | undefined>>
  const root: Tree = new Map()

  for (const track of tracks) {
    const {pathToProp} = track
    if (obj.template.isNonSequencablePropPath(pathToProp)) continue

    const parentPath = pathToProp.map(String)
    const lastKey = parentPath.pop()!
    let parent = root
    for (const key of parentPath) {
      let child = parent.get(key) as Tree | undefined
      if (!child) parent.set(key, (child = new Map()))
      parent = child
    }
    parent.set(lastKey, createTrackReader(obj, config, track))
  }

  const toReader = (tree: Tree): Reader<SheetObjectPropsValue> =>
    createMapReader(
      new Map(
        [...tree].map(([key, node]) => [
          key,
          node instanceof Map ? toReader(node) : node,
        ]),
      ),
    )
  return toReader(root)
}

const noValues: SheetObjectPropsValue = {}

function getSequencedValues(obj: SheetObject): Prism<SheetObjectPropsValue> {
  return prism(() => {
    const activeVariant = val(obj.sheet.effectiveActiveSequenceVariantD)
    const tracks = val(
      obj.template.getArrayOfValidSequenceTracks(
        isSheetPropsObjectKey(obj.address.objectKey)
          ? DEFAULT_SEQUENCE_VARIANT
          : activeVariant,
      ),
    )
    if (tracks.length === 0) return noValues

    const config = val(obj.template.configPointer)
    const read = prism.memo(
      'read',
      () => createTracksReader(obj, config, tracks),
      [config, tracks],
    )

    // Reading all the tracks here, instead of giving each its own prism, keeps the cost of a frame low for objects
    // with many sequenced props.
    return read(
      val(
        obj.template.project.pointers.historic.sheetsById[obj.address.sheetId],
      ),
      val(obj.sheet.getSequence(activeVariant).positionPrism),
    )
  })
}

export function mergeSequencedValuesIntoFinal(
  obj: SheetObject,
  base: SheetObjectPropsValue,
  withSeqsCache: WeakMap<object, WeakMap<object, object>>,
): SheetObjectPropsValue {
  const sequencedValuesD = prism.memo('seq', () => getSequencedValues(obj), [])
  return deepMergeWithCache(base, val(sequencedValuesD), withSeqsCache)
}
