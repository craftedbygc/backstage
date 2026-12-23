import deepEqual from 'fast-deep-equal'
import type {SheetAhistoricState} from '@unseenco/backstage/projects/store/storeTypes'
import type {
  HistoricPositionalSequence,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  DEFAULT_SEQUENCE_LENGTH,
  DEFAULT_SEQUENCE_SUB_UNITS,
} from '@unseenco/backstage/studio/propEditors/untouchedSequence'
import {SHEET_PROPS_OBJECT_KEY} from '@unseenco/backstage-shared/utils/sheetProps'
import {anySharedValueHasDiverged} from '@unseenco/backstage/studio/utils/sharedProps'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'

/** Treat empty override objects as equivalent to missing entries. */
function normalizeStaticOverrideEntry(
  value: SerializableMap | undefined,
): SerializableMap | undefined {
  if (value === undefined) {
    return undefined
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  ) {
    return undefined
  }
  return value
}

function objectStaticOverridesDiffer(
  currentSheet: SheetState_Historic | undefined,
  onDiskSheet: SheetState_Historic | undefined,
  objectKey: ObjectAddressKey,
): boolean {
  if (
    !deepEqual(
      normalizeStaticOverrideEntry(
        currentSheet?.staticOverrides?.byObject?.[objectKey],
      ),
      normalizeStaticOverrideEntry(
        onDiskSheet?.staticOverrides?.byObject?.[objectKey],
      ),
    )
  ) {
    return true
  }

  const variantIds = new Set([
    ...Object.keys(currentSheet?.staticOverridesByVariant ?? {}),
    ...Object.keys(onDiskSheet?.staticOverridesByVariant ?? {}),
  ])

  for (const variantId of variantIds) {
    if (
      !deepEqual(
        normalizeStaticOverrideEntry(
          currentSheet?.staticOverridesByVariant?.[variantId]?.byObject?.[
            objectKey
          ],
        ),
        normalizeStaticOverrideEntry(
          onDiskSheet?.staticOverridesByVariant?.[variantId]?.byObject?.[
            objectKey
          ],
        ),
      )
    ) {
      return true
    }
  }

  return false
}

/**
 * Clearing a track's last keyframes leaves `{trackData: {}, trackIdByPropPath: {}}`
 * behind; that is the same as no tracks at all.
 */
function normalizeObjectTracks(
  value: {trackData?: object; trackIdByPropPath?: object} | undefined,
) {
  if (
    !value ||
    (Object.keys(value.trackData ?? {}).length === 0 &&
      Object.keys(value.trackIdByPropPath ?? {}).length === 0)
  ) {
    return undefined
  }
  return value
}

function objectSequenceTracksDiffer(
  currentSheet: SheetState_Historic | undefined,
  onDiskSheet: SheetState_Historic | undefined,
  objectKey: ObjectAddressKey,
): boolean {
  const sequenceIds = new Set([
    ...Object.keys(currentSheet?.sequencesById ?? {}),
    ...Object.keys(onDiskSheet?.sequencesById ?? {}),
  ])

  for (const sequenceId of sequenceIds) {
    if (
      !deepEqual(
        normalizeObjectTracks(
          currentSheet?.sequencesById?.[sequenceId]?.tracksByObject?.[
            objectKey
          ],
        ),
        normalizeObjectTracks(
          onDiskSheet?.sequencesById?.[sequenceId]?.tracksByObject?.[objectKey],
        ),
      )
    ) {
      return true
    }
  }

  // Legacy `sequence` field (pre-variants) — only compare when present on either side
  if (currentSheet?.sequence || onDiskSheet?.sequence) {
    if (
      !deepEqual(
        normalizeObjectTracks(
          currentSheet?.sequence?.tracksByObject?.[objectKey],
        ),
        normalizeObjectTracks(
          onDiskSheet?.sequence?.tracksByObject?.[objectKey],
        ),
      )
    ) {
      return true
    }
  }

  return false
}

export function objectKeysReferencedInSheet(
  sheet: SheetState_Historic | undefined,
): Set<ObjectAddressKey> {
  const keys = new Set<ObjectAddressKey>()

  for (const objectKey of Object.keys(sheet?.staticOverrides?.byObject ?? {})) {
    keys.add(objectKey as ObjectAddressKey)
  }

  for (const variantSheet of Object.values(
    sheet?.staticOverridesByVariant ?? {},
  )) {
    for (const objectKey of Object.keys(variantSheet?.byObject ?? {})) {
      keys.add(objectKey as ObjectAddressKey)
    }
  }

  for (const sequence of Object.values(sheet?.sequencesById ?? {})) {
    for (const objectKey of Object.keys(sequence?.tracksByObject ?? {})) {
      keys.add(objectKey as ObjectAddressKey)
    }
  }

  for (const objectKey of Object.keys(sheet?.sequence?.tracksByObject ?? {})) {
    keys.add(objectKey as ObjectAddressKey)
  }

  for (const objectKey of Object.keys(sheet?.createdObjects ?? {})) {
    keys.add(objectKey as ObjectAddressKey)
  }

  return keys
}

export function sheetObjectDivergesFromSavedState(
  currentSheet: SheetState_Historic | undefined,
  onDiskSheet: SheetState_Historic | undefined,
  objectKey: ObjectAddressKey,
  currentAhistoricSheet: SheetAhistoricState | undefined,
): boolean {
  if (
    !deepEqual(
      currentSheet?.createdObjects?.[objectKey],
      onDiskSheet?.createdObjects?.[objectKey],
    )
  ) {
    return true
  }

  if (objectStaticOverridesDiffer(currentSheet, onDiskSheet, objectKey)) {
    return true
  }

  if (objectSequenceTracksDiffer(currentSheet, onDiskSheet, objectKey)) {
    return true
  }

  const currentAhistoric =
    currentAhistoricSheet?.staticOverrides?.byObject?.[objectKey]
  // Ahistoric overrides are studio-only and never part of on-disk JSON, so any
  // presence counts as a divergence (same rule as propHasDivergedFromSavedState).
  if (!deepEqual(currentAhistoric, undefined)) {
    return true
  }

  return false
}

/**
 * Returns true when anything on this sheet object differs from the project
 * state loaded from on-disk JSON (`config.state` passed to `getProject()`).
 */
export function objectHasDivergedFromSavedState(obj: SheetObject): boolean {
  const loadedProjectHistoric = getSavedProjectState(obj.template.project)
  if (!loadedProjectHistoric) {
    return false
  }

  const studio = getStudio()!
  const {projectId, sheetId, objectKey} = obj.address

  const currentProjectHistoric = val(
    studio.atomP.historic.coreByProject[projectId],
  )
  const currentProjectAhistoric = val(
    studio.atomP.ahistoric.coreByProject[projectId],
  )

  const currentSheet = currentProjectHistoric?.sheetsById[sheetId]
  const onDiskSheet = loadedProjectHistoric.sheetsById[sheetId]
  const currentAhistoricSheet = currentProjectAhistoric?.sheetsById?.[sheetId]

  return (
    sheetObjectDivergesFromSavedState(
      currentSheet,
      onDiskSheet,
      objectKey,
      currentAhistoricSheet,
    ) ||
    anySharedValueHasDiverged(
      obj,
      currentProjectHistoric?.sheetsById,
      loadedProjectHistoric.sheetsById,
      getStudioActiveSequenceVariant(obj.sheet.address),
    )
  )
}

/** A missing sequence equals one at the default length and sub-units. */
const sequenceLevelProps = (
  sequence: HistoricPositionalSequence | undefined,
) => {
  if (!sequence) {
    return undefined
  }
  const props = {
    length: sequence.length,
    subUnitsPerUnit: sequence.subUnitsPerUnit,
  }
  return props.length === DEFAULT_SEQUENCE_LENGTH &&
    props.subUnitsPerUnit === DEFAULT_SEQUENCE_SUB_UNITS
    ? undefined
    : props
}

/**
 * True when the sheet's own props differ from the saved state: each
 * sequence's length and sub-units, which sequences exist, which objects a
 * variant overrides, and created objects that were deleted. Anything per
 * object (values, tracks) is left to the object rows.
 */
export function sheetLevelDivergesFromSavedState(
  currentSheet: SheetState_Historic | undefined,
  onDiskSheet: SheetState_Historic | undefined,
): boolean {
  const sequenceIds = new Set([
    ...Object.keys(currentSheet?.sequencesById ?? {}),
    ...Object.keys(onDiskSheet?.sequencesById ?? {}),
  ])
  for (const id of sequenceIds) {
    if (
      !deepEqual(
        sequenceLevelProps(currentSheet?.sequencesById?.[id]),
        sequenceLevelProps(onDiskSheet?.sequencesById?.[id]),
      )
    ) {
      return true
    }
  }

  if (
    !deepEqual(
      sequenceLevelProps(currentSheet?.sequence),
      sequenceLevelProps(onDiskSheet?.sequence),
    )
  ) {
    return true
  }

  // One that was added shows it on its own row.
  for (const objectKey of Object.keys(onDiskSheet?.createdObjects ?? {})) {
    if (!currentSheet?.createdObjects?.[objectKey as ObjectAddressKey]) {
      return true
    }
  }

  const overrides = (sheet: SheetState_Historic | undefined) =>
    Object.fromEntries(
      Object.entries(sheet?.variantObjectOverrides ?? {}).filter(
        ([, keys]) => keys && keys.length > 0,
      ),
    )
  return !deepEqual(overrides(currentSheet), overrides(onDiskSheet))
}

/**
 * Sheet-level settings (sequences, variant overrides) plus the sheet's own
 * props, which live on the reserved sheet-props object.
 */
export function sheetOwnStateDivergesFromSavedState(
  currentSheet: SheetState_Historic | undefined,
  onDiskSheet: SheetState_Historic | undefined,
  currentAhistoricSheet: SheetAhistoricState | undefined,
): boolean {
  return (
    sheetLevelDivergesFromSavedState(currentSheet, onDiskSheet) ||
    sheetObjectDivergesFromSavedState(
      currentSheet,
      onDiskSheet,
      SHEET_PROPS_OBJECT_KEY,
      currentAhistoricSheet,
    )
  )
}

/** True when the sheet's own props differ from the saved project state. */
export function sheetHasDivergedFromSavedState(sheet: Sheet): boolean {
  const loadedProjectHistoric = getSavedProjectState(sheet.template.project)
  if (!loadedProjectHistoric) {
    return false
  }
  const {projectId, sheetId} = sheet.address
  const studio = getStudio()!
  const currentProjectHistoric = val(
    studio.atomP.historic.coreByProject[projectId],
  )
  const currentProjectAhistoric = val(
    studio.atomP.ahistoric.coreByProject[projectId],
  )
  return sheetOwnStateDivergesFromSavedState(
    currentProjectHistoric?.sheetsById[sheetId],
    loadedProjectHistoric.sheetsById[sheetId],
    currentProjectAhistoric?.sheetsById?.[sheetId],
  )
}
