import cloneDeep from 'lodash-es/cloneDeep'
import deepEqual from 'fast-deep-equal'
import type {BasicKeyframedTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {isBasicKeyframedTrack} from '@unseenco/backstage-shared/sequence/trackData'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {PropTypeConfig_Compound} from '@unseenco/backstage/propTypes'
import {
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  DEFAULT_SEQUENCE_VARIANT,
  blockInheritedSequencePropOnVariantInSheet,
  ensureSequenceStateInSheet,
  getEditedSequenceVariantForObject,
  getSequenceStateFromSheet,
  getVariantOwnStaticOverridesByObject,
  unblockInheritedSequencePropOnVariantInSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {SerializablePrimitive} from '@unseenco/backstage-shared/utils/types'
import {generateSequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {val} from '@unseenco/backstage/dataverse'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  sharedAddressOf,
  sharedValueHasDiverged,
  storedStaticValue,
} from '@unseenco/backstage/studio/utils/sharedProps'
import {isBackstageLiteStudioLocked} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'

type SheetState = Parameters<typeof getSequenceStateFromSheet>[0]

/**
 * The variants a prop is reverted in. Both are the one its edits go to, except
 * that a track the shown variant has of its own is reverted there.
 */
function getVariantsToRevert(
  currentSheetState: SheetState,
  shownVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
): {staticVariant: SequenceVariantId; trackVariant: SequenceVariantId} {
  const staticVariant = getEditedSequenceVariantForObject(
    currentSheetState,
    shownVariant,
    objectKey,
  )
  const hasOwnTrack =
    !isBackstageLiteStudioLocked() &&
    !!getTrackAtPropPath(currentSheetState, shownVariant, objectKey, pathToProp)
  return {
    staticVariant,
    trackVariant: hasOwnTrack ? shownVariant : staticVariant,
  }
}

function getTrackAtPropPath(
  sheetState: SheetState,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
): {trackId: SequenceTrackId; track: BasicKeyframedTrack} | undefined {
  const encodedPropPath = encodePathToProp(pathToProp)
  const tracksOfObject = getSequenceStateFromSheet(sheetState, sequenceVariant)
    ?.tracksByObject[objectKey]

  if (!tracksOfObject) return undefined

  const trackId = tracksOfObject.trackIdByPropPath[encodedPropPath]
  if (typeof trackId !== 'string') return undefined

  const track = tracksOfObject.trackData[trackId]
  if (!track || !isBasicKeyframedTrack(track)) return undefined

  return {trackId, track}
}

/**
 * The variant's own value. Not the default variant's when it has none: writing
 * that one back would give the variant a value that was never saved.
 */
const ownStaticAtPath = (
  sheetState: SheetState,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
) =>
  getDeep(
    getVariantOwnStaticOverridesByObject(
      sheetState,
      isSheetPropsObjectKey(objectKey)
        ? DEFAULT_SEQUENCE_VARIANT
        : sequenceVariant,
    )?.[objectKey] ?? {},
    pathToProp,
  )

function staticOverrideAtPathDiffers(
  currentSheetState: SheetState,
  onDiskSheetState: SheetState,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
): boolean {
  return !deepEqual(
    ownStaticAtPath(currentSheetState, sequenceVariant, objectKey, pathToProp),
    ownStaticAtPath(onDiskSheetState, sequenceVariant, objectKey, pathToProp),
  )
}

function sequenceAtPathDiffers(
  currentSheetState: SheetState,
  onDiskSheetState: SheetState,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
): boolean {
  const currentTrack = getTrackAtPropPath(
    currentSheetState,
    sequenceVariant,
    objectKey,
    pathToProp,
  )
  const onDiskTrack = getTrackAtPropPath(
    onDiskSheetState,
    sequenceVariant,
    objectKey,
    pathToProp,
  )

  return !deepEqual(currentTrack?.track.keyframes, onDiskTrack?.track.keyframes)
}

function deleteTrackAtPropPath(
  sheetState: NonNullable<SheetState>,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
): void {
  const encodedPropPath = encodePathToProp(pathToProp)
  const tracksOfObject = getSequenceStateFromSheet(sheetState, sequenceVariant)
    ?.tracksByObject[objectKey]

  if (!tracksOfObject) return

  const trackId = tracksOfObject.trackIdByPropPath[encodedPropPath]
  if (typeof trackId !== 'string') return

  delete tracksOfObject.trackIdByPropPath[encodedPropPath]
  delete tracksOfObject.trackData[trackId]
}

function restoreTrackAtPropPath(
  sheetState: NonNullable<SheetState>,
  sequenceVariant: SequenceVariantId,
  objectKey: ObjectAddressKey,
  pathToProp: PathToProp,
  onDiskTrackId: SequenceTrackId,
  onDiskTrack: BasicKeyframedTrack,
): void {
  const encodedPropPath = encodePathToProp(pathToProp)
  const sequenceState = ensureSequenceStateInSheet(sheetState, sequenceVariant)
  sequenceState.tracksByObject[objectKey] ??= {
    trackData: {},
    trackIdByPropPath: {},
  }
  const tracksOfObject = sequenceState.tracksByObject[objectKey]!

  const currentTrackId = tracksOfObject.trackIdByPropPath[encodedPropPath]
  if (typeof currentTrackId === 'string' && currentTrackId !== onDiskTrackId) {
    delete tracksOfObject.trackData[currentTrackId]
  }

  tracksOfObject.trackIdByPropPath[encodedPropPath] = onDiskTrackId
  tracksOfObject.trackData[onDiskTrackId] = cloneDeep(onDiskTrack)
}

function revertStaticOverrideToSavedState(
  stateEditors: IStateEditors,
  obj: SheetObject,
  pathToProp: PathToProp,
  sequenceVariant: SequenceVariantId,
  currentSheetState: NonNullable<SheetState>,
  onDiskSheetState: SheetState,
): void {
  const propAddress = {
    ...obj.address,
    pathToProp,
    sequenceVariant,
  }

  const onDiskStatic = ownStaticAtPath(
    onDiskSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
  ) as SerializablePrimitive | undefined

  if (onDiskStatic === undefined) {
    stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(
      propAddress,
    )
    return
  }

  if (
    !isBackstageLiteStudioLocked() &&
    getTrackAtPropPath(
      currentSheetState,
      sequenceVariant,
      obj.address.objectKey,
      pathToProp,
    )
  ) {
    stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsStatic(
      {
        ...propAddress,
        value: onDiskStatic,
      },
    )
    return
  }

  stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp(
    {
      ...propAddress,
      value: onDiskStatic,
    },
  )
}

function revertSequenceAtPathToSavedState(
  stateEditors: IStateEditors,
  obj: SheetObject,
  pathToProp: PathToProp,
  sequenceVariant: SequenceVariantId,
  currentSheetState: NonNullable<SheetState>,
  onDiskSheetState: SheetState,
  propConfig: PropTypeConfig,
): void {
  const propAddress = {
    ...obj.address,
    pathToProp,
    sequenceVariant,
  }

  const onDiskTrackInfo = getTrackAtPropPath(
    onDiskSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
  )
  const currentTrackInfo = getTrackAtPropPath(
    currentSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
  )

  if (!onDiskTrackInfo) {
    deleteTrackAtPropPath(
      currentSheetState,
      sequenceVariant,
      obj.address.objectKey,
      pathToProp,
    )

    if (sequenceVariant !== DEFAULT_SEQUENCE_VARIANT) {
      const encodedPropPath = encodePathToProp(pathToProp)
      unblockInheritedSequencePropOnVariantInSheet(
        currentSheetState,
        sequenceVariant,
        obj.address.objectKey,
        encodedPropPath,
      )

      const onDiskVariantTracks = getSequenceStateFromSheet(
        onDiskSheetState,
        sequenceVariant,
      )?.tracksByObject[obj.address.objectKey]

      if (
        onDiskVariantTracks?.unsequencedPropPaths?.includes(encodedPropPath)
      ) {
        blockInheritedSequencePropOnVariantInSheet(
          currentSheetState,
          sequenceVariant,
          obj.address.objectKey,
          encodedPropPath,
        )
        return
      }

      const onDiskDefaultTrack = getTrackAtPropPath(
        onDiskSheetState,
        DEFAULT_SEQUENCE_VARIANT,
        obj.address.objectKey,
        pathToProp,
      )

      if (onDiskDefaultTrack) {
        restoreTrackAtPropPath(
          currentSheetState,
          sequenceVariant,
          obj.address.objectKey,
          pathToProp,
          generateSequenceTrackId(),
          onDiskDefaultTrack.track,
        )
      }
    }

    return
  }

  if (!currentTrackInfo) {
    stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
      propAddress,
      propConfig,
    )
  }

  restoreTrackAtPropPath(
    currentSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
    onDiskTrackInfo.trackId,
    onDiskTrackInfo.track,
  )
}

export function propCanRevertToSavedState(
  obj: SheetObject,
  pathToProp: PathToProp,
  opts?: {
    sequenceVariant?: SequenceVariantId
  },
): boolean {
  const loadedProjectHistoric = getSavedProjectState(obj.template.project)
  if (!loadedProjectHistoric) return false

  const sequenceVariant =
    opts?.sequenceVariant ?? getStudioActiveSequenceVariant(obj.sheet.address)
  const sheetId = obj.address.sheetId
  const currentSheetsById = val(
    getStudio()!.atomP.historic.coreByProject[obj.address.projectId],
  )?.sheetsById
  const currentSheetState = currentSheetsById?.[sheetId]
  const onDiskSheetState = loadedProjectHistoric.sheetsById[sheetId]
  const {staticVariant, trackVariant} = getVariantsToRevert(
    currentSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
  )

  return (
    staticOverrideAtPathDiffers(
      currentSheetState,
      onDiskSheetState,
      staticVariant,
      obj.address.objectKey,
      pathToProp,
    ) ||
    (!isBackstageLiteStudioLocked() &&
      sequenceAtPathDiffers(
        currentSheetState,
        onDiskSheetState,
        trackVariant,
        obj.address.objectKey,
        pathToProp,
      )) ||
    sharedValueHasDiverged(
      obj,
      pathToProp,
      currentSheetsById,
      loadedProjectHistoric.sheetsById,
      sequenceVariant,
    )
  )
}

/**
 * Puts back the saved shared value, on every sheet, when that's what the saved
 * state shows for this prop here.
 */
function revertSharedValueToSavedState(
  stateEditors: IStateEditors,
  obj: SheetObject,
  pathToProp: PathToProp,
  sequenceVariant: SequenceVariantId,
  savedSheetsById: Parameters<typeof storedStaticValue>[0],
): void {
  const shared = sharedAddressOf(obj.template)
  if (!shared) return
  const {sheetsById} = stateEditors.coreByProject.historic
  const current = {[shared.sheetId]: sheetsById._ensure(shared)}
  if (
    !sharedValueHasDiverged(
      obj,
      pathToProp,
      current,
      savedSheetsById,
      sequenceVariant,
    )
  ) {
    return
  }
  const address = {...shared, pathToProp}
  const saved = storedStaticValue(savedSheetsById, shared, pathToProp)
  if (saved === undefined) {
    sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(address)
  } else {
    sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp({
      ...address,
      value: saved as SerializablePrimitive,
    })
  }
}

export function revertPropToSavedState(
  stateEditors: IStateEditors,
  obj: SheetObject,
  pathToProp: PathToProp,
  propConfig: PropTypeConfig,
  opts?: {
    sequenceVariant?: SequenceVariantId
  },
): void {
  const loadedProjectHistoric = getSavedProjectState(obj.template.project)
  if (!loadedProjectHistoric) return

  const sequenceVariant =
    opts?.sequenceVariant ?? getStudioActiveSequenceVariant(obj.sheet.address)
  const sheetId = obj.address.sheetId
  const currentSheetState =
    stateEditors.coreByProject.historic.sheetsById._ensure(obj.address)
  const onDiskSheetState = loadedProjectHistoric.sheetsById[sheetId]

  revertSharedValueToSavedState(
    stateEditors,
    obj,
    pathToProp,
    sequenceVariant,
    loadedProjectHistoric.sheetsById,
  )

  const {staticVariant, trackVariant} = getVariantsToRevert(
    currentSheetState,
    sequenceVariant,
    obj.address.objectKey,
    pathToProp,
  )

  const staticDiffers = staticOverrideAtPathDiffers(
    currentSheetState,
    onDiskSheetState,
    staticVariant,
    obj.address.objectKey,
    pathToProp,
  )
  const sequenceDiffers =
    !isBackstageLiteStudioLocked() &&
    sequenceAtPathDiffers(
      currentSheetState,
      onDiskSheetState,
      trackVariant,
      obj.address.objectKey,
      pathToProp,
    )

  if (!staticDiffers && !sequenceDiffers) return

  if (staticDiffers) {
    revertStaticOverrideToSavedState(
      stateEditors,
      obj,
      pathToProp,
      staticVariant,
      currentSheetState,
      onDiskSheetState,
    )
  }

  if (!isBackstageLiteStudioLocked() && sequenceDiffers) {
    revertSequenceAtPathToSavedState(
      stateEditors,
      obj,
      pathToProp,
      trackVariant,
      currentSheetState,
      onDiskSheetState,
      propConfig,
    )
  }
}

export function compoundCanRevertToSavedState(
  obj: SheetObject,
  pathToProp: PathToProp,
  propConfig: PropTypeConfig_Compound<{}>,
): boolean {
  for (const {path, conf} of iteratePropType(propConfig, pathToProp)) {
    if (isPropConfigComposite(conf)) continue
    if (propCanRevertToSavedState(obj, path)) {
      return true
    }
  }
  return false
}
