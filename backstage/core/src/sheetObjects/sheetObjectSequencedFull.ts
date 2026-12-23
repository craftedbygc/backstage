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
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import {
  listSequenceClipSourceTracks,
  listSequenceClips,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type SheetObject from './SheetObject'
import createTreeReader from './createTreeReader'
import type {Reader} from './createTreeReader'
import createSequenceClipsReader from './createSequenceClipsReader'
import type {IClipsReader} from './createSequenceClipsReader'

type SheetObjectPropsValue = SerializableMap

type ITracks =
  ReturnType<
    SheetObject['template']['getArrayOfValidSequenceTracks']
  > extends Prism<infer V>
    ? V
    : never

type TrackReaderArgs = [
  sheetState: SheetState_Historic | undefined,
  position: number,
]

function createTrackReader(
  obj: SheetObject,
  config: PropTypeConfig,
  {pathToProp, trackId, trackVariant}: ITracks[number],
): Reader<TrackReaderArgs, SerializableValue | undefined> {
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
const createTracksReader = (
  obj: SheetObject,
  config: PropTypeConfig,
  tracks: ITracks,
) =>
  createTreeReader(
    tracks
      .filter((t) => !obj.template.isNonSequencablePropPath(t.pathToProp))
      .map((track) => ({
        path: track.pathToProp,
        read: createTrackReader(obj, config, track),
      })),
  )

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

/** The clips on the object. Returns the same array until one of them changes. */
function getSequenceClips(
  obj: SheetObject,
  variant: SequenceVariantId,
): Prism<SequenceClip[]> {
  const {template} = obj
  return template._cache.get(`getSequenceClips:${variant}`, () =>
    prism(() => {
      const last = prism.ref<SequenceClip[]>('last', [])
      const next = listSequenceClips(
        val(template.pointerToSheetState),
        variant,
        template.address.objectKey,
      )
      const isSame =
        next.length === last.current.length &&
        next.every(({clip}, i) => clip === last.current[i].clip)
      return isSame ? last.current : (last.current = next)
    }),
  )
}

/** Reads the values the object's clips give it. `undefined` when it has no clip with a source. */
function getClipsReader(obj: SheetObject): Prism<IClipsReader | undefined> {
  return prism(() => {
    const clips = val(
      getSequenceClips(obj, val(obj.sheet.effectiveActiveSequenceVariantD)),
    )
    if (clips.length === 0) return undefined

    const config = val(obj.template.configPointer)
    const {sheetsById} = obj.template.project.pointers.historic
    const sources = clips.map(({clip}) =>
      listSequenceClipSourceTracks(
        val(sheetsById[clip.source.sheetId]),
        clip.source,
      ),
    )
    return prism.memo(
      'reader',
      () => createSequenceClipsReader(obj, config, clips, sources),
      // Any edit of a source's sheet ends up here, but only its keyframes matter
      [
        config,
        clips,
        ...sources.flat().flatMap((s) => [s.encodedPath, s.track]),
      ],
    )
  })
}

export function mergeSequencedValuesIntoFinal(
  obj: SheetObject,
  base: SheetObjectPropsValue,
  withSeqsCache: WeakMap<object, WeakMap<object, object>>,
): SheetObjectPropsValue {
  const sequencedValuesD = prism.memo('seq', () => getSequencedValues(obj), [])
  const sequencedValues = val(sequencedValuesD)
  const withSeqs = deepMergeWithCache(base, sequencedValues, withSeqsCache)

  const readClips = val(prism.memo('clips', () => getClipsReader(obj), []))
  if (!readClips) return withSeqs

  const position = val(
    obj.sheet.getSequence(val(obj.sheet.effectiveActiveSequenceVariantD))
      .positionPrism,
  )
  return deepMergeWithCache(
    withSeqs,
    readClips(position, sequencedValues, withSeqs),
    prism.memo('withClipsCache', () => new WeakMap(), []),
  )
}
