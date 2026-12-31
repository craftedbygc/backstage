import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {isBasicKeyframedTrack} from '@unseenco/backstage-shared/sequence/trackData'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {emptyObject} from '@unseenco/backstage-shared/utils'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import {listSequenceClipSourceTracks} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {readPathOfClip} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import {positionInValues} from '@unseenco/backstage-shared/sequence/pathOnObject'
import {getSequenceClipsOfObject} from '@unseenco/backstage-shared/sequence/getSequenceClipsOfObject'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type Sequence from '@unseenco/backstage/sequences/Sequence'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from './SheetObject'
import createTracksReader from './createTracksReader'
import type {ITracksReader} from './createTracksReader'
import type {ValidSequenceTracks} from './validSequenceTracks'
import createSequenceClipsReader from './createSequenceClipsReader'
import type {IClipsReader} from './createSequenceClipsReader'

type SheetObjectPropsValue = SerializableMap

/** Puts what plays over `base`. Only depends on the position, so it's cheap to call in a prism on every frame. */
export type IPlayedValuesReader = (
  base: SheetObjectPropsValue,
) => SheetObjectPropsValue

const readNothing: IPlayedValuesReader = (base) => base

/**
 * Creates a function that prepares a reader of an object's keyframes. Call it in a prism: it depends on everything that
 * changes with an edit, so that the prism that runs on every frame doesn't have to. What it remembers only depends on
 * what it's given, so it can be kept for as long as the object.
 */
function createSequencedValuesPreparer(
  obj: SheetObject,
): () => IPlayedValuesReader {
  let variant: SequenceVariantId | undefined
  let tracksD: Prism<ValidSequenceTracks>
  let sequence: Sequence
  let config: PropTypeConfig | undefined
  let tracks: ValidSequenceTracks | undefined
  let reader: ITracksReader
  let play: IPlayedValuesReader

  return () => {
    const activeVariant = val(obj.sheet.effectiveActiveSequenceVariantD)
    // Two variants can have the same tracks, but not the same sequence
    const isOtherVariant = activeVariant !== variant
    if (isOtherVariant) {
      variant = activeVariant
      tracksD = obj.template.getArrayOfValidSequenceTracks(
        isSheetPropsObjectKey(obj.address.objectKey)
          ? DEFAULT_SEQUENCE_VARIANT
          : activeVariant,
      )
      sequence = obj.sheet.getSequence(activeVariant)
    }
    const newTracks = tracksD.getValue()
    if (newTracks.length === 0) return readNothing

    const newConfig = val(obj.template.configPointer)
    const isNew = newTracks !== tracks || newConfig !== config
    if (isNew) {
      tracks = newTracks
      config = newConfig
      reader = createTracksReader(obj.address.objectKey, config, tracks)
    }
    // Any edit of the sheet ends up here. Most of them are of another object, and give the same function
    const hasChanged = reader.update(val(obj.template.pointerToSheetState))
    if (isNew || hasChanged || isOtherVariant) {
      const {read} = reader
      const {positionPrism} = sequence
      // Reading all the tracks at once, instead of giving each its own prism, keeps the cost of a frame low for objects
      // with many sequenced props.
      play = (base) => read(positionPrism.getValue(), base)
    }
    return play
  }
}

/** Where an object of the sheet is now, for paths that look at it. */
function positionOnSheet(sheet: Sheet, objectKey: string) {
  const object = val(sheet.objectsP[objectKey as ObjectAddressKey])
  return object && positionInValues(val(object.getValues(true)))
}

/** Reads the values the object's clips give it. `undefined` when it has no clip with a source. */
function getClipsReader(
  obj: SheetObject,
  isForPosition: boolean,
): Prism<IClipsReader | undefined> {
  return prism(() => {
    const clips = val(
      getSequenceClipsOfObject(
        obj.template,
        val(obj.sheet.effectiveActiveSequenceVariantD),
      ),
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
    const paths = clips.map(({clip}) =>
      readPathOfClip(
        obj.template.project,
        clip.source,
        obj.address.sheetInstanceId,
      ),
    )
    return prism.memo(
      'reader',
      () =>
        createSequenceClipsReader(
          obj,
          config,
          clips,
          sources,
          paths.map(
            (found) =>
              found && {
                path: found.path,
                positionOf: (objectKey) =>
                  isForPosition
                    ? undefined
                    : positionOnSheet(
                        found.object?.sheet ?? obj.sheet,
                        objectKey,
                      ),
              },
          ),
        ),
      // Any edit of a source's sheet ends up here, but only its keyframes matter
      [
        config,
        obj.template.getTransientPropPaths(),
        obj.template.getStaticPropPaths(),
        clips,
        ...sources.flat().flatMap((s) => [s.encodedPath, s.track]),
        ...paths.flatMap((found) => [found?.path, found?.object]),
      ],
    )
  })
}

/** Whether keyframes or an animation clip play a prop, in the variant shown. */
export function isPropSequenced(obj: SheetObject, path: PathToProp): boolean {
  return prism(() => {
    const own = createSequencedValuesPreparer(obj)()(emptyObject)
    if (getDeep(own, path) !== undefined) return true

    const readClips = val(getClipsReader(obj, true))
    if (!readClips) return false
    const values = readClips(0, own, val(obj.getUnsequencedValues()))
    return getDeep(values, path) !== undefined
  }).getValue()
}

/** Like `createSequencedValuesPreparer()`, for everything that plays on an object: keyframes and clips. */
export function createPlayedValuesPreparer(
  obj: SheetObject,
  /** See `SheetObject.getValues()` */
  isForPosition: boolean,
): () => IPlayedValuesReader {
  const prepareSequenced = createSequencedValuesPreparer(obj)
  let clips:
    | undefined
    | {
        readerD: ReturnType<typeof getClipsReader>
        prepareOwn: ReturnType<typeof createSequencedValuesPreparer>
        cache: WeakMap<object, object>
      }
  let lastInputs: unknown[] = []
  let play: IPlayedValuesReader

  return () => {
    const readSequenced = prepareSequenced()

    // Most objects have no clips, so they get no prism for them
    if (!mayHaveClips(obj)) return readSequenced
    clips ??= {
      readerD: getClipsReader(obj, isForPosition),
      prepareOwn: createSequencedValuesPreparer(obj),
      cache: new WeakMap(),
    }
    const {cache} = clips
    const readClips = val(clips.readerD)
    if (!readClips) return readSequenced

    const readOwn = clips.prepareOwn()
    const {positionPrism} = obj.sheet.getSequence(
      val(obj.sheet.effectiveActiveSequenceVariantD),
    )
    const inputs = [readSequenced, readClips, readOwn, positionPrism]
    if (inputs.some((input, i) => input !== lastInputs[i])) {
      lastInputs = inputs
      play = (base) => {
        const withSequenced = readSequenced(base)
        return deepMergeWithCache(
          withSequenced,
          readClips(
            positionPrism.getValue(),
            readOwn(emptyObject),
            withSequenced,
          ),
          cache,
        )
      }
    }
    return play
  }
}

const clipsInSheetState = new WeakMap<SheetState_Historic, Set<string>>()

/** Whether an object has a clip in any variant. Reads the sheet's state once for all of its objects. */
function mayHaveClips(obj: SheetObject): boolean {
  const sheetState = val(obj.template.pointerToSheetState)
  if (!sheetState) return false
  let keys = clipsInSheetState.get(sheetState)
  if (!keys) {
    keys = new Set()
    for (const sequence of [
      sheetState.sequence,
      ...Object.values(sheetState.sequencesById ?? {}),
    ]) {
      for (const [key, tracks] of Object.entries(
        sequence?.tracksByObject ?? {},
      )) {
        for (const id in tracks?.trackData) {
          const track = tracks!.trackData[id as SequenceTrackId]
          if (track && !isBasicKeyframedTrack(track)) keys.add(key)
        }
      }
    }
    clipsInSheetState.set(sheetState, keys)
  }
  return keys.has(obj.address.objectKey)
}
