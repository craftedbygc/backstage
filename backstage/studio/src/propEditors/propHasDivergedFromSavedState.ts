import deepEqual from 'fast-deep-equal'
import type {SheetAhistoricState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  getEffectiveStaticOverrideForObject,
  getSequenceStateFromSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {sharedValueHasDiverged} from '@unseenco/backstage/studio/utils/sharedProps'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'

function staticOverrideAtPathDiffers(
  currentSheetState: Parameters<typeof getEffectiveStaticOverrideForObject>[0],
  onDiskSheetState: Parameters<typeof getEffectiveStaticOverrideForObject>[0],
  sequenceVariant: SequenceVariantId,
  objectKey: SheetObject['address']['objectKey'],
  pathToProp: PathToProp,
  config: PropTypeConfig,
): boolean {
  const staticAtPath = (sheetState: typeof currentSheetState) =>
    getDeep(
      getEffectiveStaticOverrideForObject(
        sheetState,
        sequenceVariant,
        objectKey,
        (saved) =>
          config.deserializeAndSanitize(saved) as SerializableMap | undefined,
      ) ?? {},
      pathToProp,
    )

  return !deepEqual(
    staticAtPath(currentSheetState),
    staticAtPath(onDiskSheetState),
  )
}

function ahistoricStaticOverrideAtPathDiffers(
  currentAhistoricSheet: SheetAhistoricState | undefined,
  onDiskAhistoricSheet: SheetAhistoricState | undefined,
  objectKey: SheetObject['address']['objectKey'],
  pathToProp: PathToProp,
): boolean {
  const currentStatic = getDeep(
    currentAhistoricSheet?.staticOverrides?.byObject?.[objectKey] ?? {},
    pathToProp,
  )
  const onDiskStatic = getDeep(
    onDiskAhistoricSheet?.staticOverrides?.byObject?.[objectKey] ?? {},
    pathToProp,
  )

  return !deepEqual(currentStatic, onDiskStatic)
}

/**
 * True when this prop's sequence track differs from the loaded JSON, at any
 * playhead position (including between keyframes).
 */
function sequenceTrackDiffers(
  currentSheetState: Parameters<typeof getSequenceStateFromSheet>[0],
  onDiskSheetState: Parameters<typeof getSequenceStateFromSheet>[0],
  obj: SheetObject,
  trackId: SequenceTrackId,
  trackVariant: SequenceVariantId,
): boolean {
  const objectKey = obj.address.objectKey

  const currentTrack = getSequenceStateFromSheet(
    currentSheetState,
    trackVariant,
  )?.tracksByObject[objectKey]?.trackData[trackId]
  const onDiskTrack = getSequenceStateFromSheet(onDiskSheetState, trackVariant)
    ?.tracksByObject[objectKey]?.trackData[trackId]

  const currentKeyframes =
    currentTrack?.type === 'BasicKeyframedTrack'
      ? currentTrack.keyframes
      : undefined
  const onDiskKeyframes =
    onDiskTrack?.type === 'BasicKeyframedTrack'
      ? onDiskTrack.keyframes
      : undefined

  return !deepEqual(currentKeyframes, onDiskKeyframes)
}

/**
 * Returns true when the prop differs from the project state loaded from the
 * on-disk JSON (`config.state` passed to `getProject()`).
 */
export function propHasDivergedFromSavedState(
  obj: SheetObject,
  pathToProp: PathToProp,
  opts?: {
    sequenceTrackId?: SequenceTrackId
    trackVariant?: SequenceVariantId
    /** @deprecated Ignored — track divergence is independent of playhead position */
    sequencePosition?: number
  },
): boolean {
  const loadedProjectHistoric = getSavedProjectState(obj.template.project)
  if (!loadedProjectHistoric) {
    return false
  }

  const studio = getStudio()!
  const projectId = obj.address.projectId
  const sheetId = obj.address.sheetId

  const currentProjectHistoric = val(
    studio.atomP.historic.coreByProject[projectId],
  )
  const currentProjectAhistoric = val(
    studio.atomP.ahistoric.coreByProject[projectId],
  )

  const currentSheetState = currentProjectHistoric?.sheetsById[sheetId]
  const onDiskSheetState = loadedProjectHistoric.sheetsById[sheetId]
  const currentAhistoricSheet = currentProjectAhistoric?.sheetsById?.[sheetId]
  const onDiskAhistoricSheet = undefined

  const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)

  if (
    staticOverrideAtPathDiffers(
      currentSheetState,
      onDiskSheetState,
      activeVariant,
      obj.address.objectKey,
      pathToProp,
      val(obj.template.configPointer),
    )
  ) {
    return true
  }

  if (
    sharedValueHasDiverged(
      obj,
      pathToProp,
      currentProjectHistoric?.sheetsById,
      loadedProjectHistoric.sheetsById,
      activeVariant,
    )
  ) {
    return true
  }

  if (
    ahistoricStaticOverrideAtPathDiffers(
      currentAhistoricSheet,
      onDiskAhistoricSheet,
      obj.address.objectKey,
      pathToProp,
    )
  ) {
    return true
  }

  if (opts?.sequenceTrackId !== undefined) {
    const trackVariant = opts.trackVariant ?? activeVariant

    if (
      sequenceTrackDiffers(
        currentSheetState,
        onDiskSheetState,
        obj,
        opts.sequenceTrackId,
        trackVariant,
      )
    ) {
      return true
    }
  }

  return false
}
