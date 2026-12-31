import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {stripDefaultPropValuesFromMap} from '@unseenco/backstage-shared/propTypes/utils'
import {isPathLocalToSheet} from '@unseenco/backstage-shared/utils/sharedObjects'
import type {
  createSharedLinkLookup,
  SharedLink,
} from '@unseenco/backstage-shared/utils/sharedObjects'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import cloneDeep from '@unseenco/backstage-shared/utils/cloneDeep'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getStaticOverridesUnderVariant,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'

type SharedLinkLookup = ReturnType<typeof createSharedLinkLookup>

type ObjectPropConfigLookup = (
  sheetId: string,
  objectKey: ObjectAddressKey,
) => PropTypeConfig | undefined

const objectPropConfigRegistry = new Map<string, PropTypeConfig>()

function objectPropConfigRegistryKey(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
): string {
  return `${projectId}\0${sheetId}\0${objectKey}`
}

export function registerObjectPropConfig(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
  config: PropTypeConfig,
): void {
  objectPropConfigRegistry.set(
    objectPropConfigRegistryKey(projectId, sheetId, objectKey),
    config,
  )
}

function lookupObjectPropConfig(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
): PropTypeConfig | undefined {
  return objectPropConfigRegistry.get(
    objectPropConfigRegistryKey(projectId, sheetId, objectKey),
  )
}

export function createObjectPropConfigLookup(
  projectId: string,
): ObjectPropConfigLookup {
  return (sheetId, objectKey) =>
    lookupObjectPropConfig(projectId, sheetId, objectKey)
}

function stripDefaultsFromObjectStaticOverrides(
  staticOverrides: SerializableMap | undefined,
  config: PropTypeConfig,
  underneath: SerializableMap | undefined,
  sharedLink: SharedLink | undefined,
): SerializableMap | undefined {
  if (!staticOverrides) return staticOverrides

  const stripped = stripDefaultPropValuesFromMap(
    staticOverrides,
    config,
    underneath,
    sharedLink && ((path) => !isPathLocalToSheet(sharedLink, path)),
  )
  return Object.keys(stripped).length > 0 ? stripped : undefined
}

function stripDefaultsFromSheetStaticOverrides(
  byObject:
    Partial<Record<ObjectAddressKey, SerializableMap | undefined>> | undefined,
  sheetId: string,
  getConfig: ObjectPropConfigLookup,
  /** The sheet's state as saved, for the values a variant sits on top of. */
  original: SheetState_Historic | undefined,
  variantId: SequenceVariantId,
  getSharedLink: SharedLinkLookup | undefined,
): void {
  if (!byObject) return

  for (const objectKey of Object.keys(byObject) as ObjectAddressKey[]) {
    const config = getConfig(sheetId, objectKey)
    if (!config) continue

    const stripped = stripDefaultsFromObjectStaticOverrides(
      byObject[objectKey],
      config,
      getStaticOverridesUnderVariant(original, variantId, objectKey),
      getSharedLink?.(sheetId, objectKey),
    )

    if (stripped) {
      byObject[objectKey] = stripped
    } else {
      delete byObject[objectKey]
    }
  }
}

/**
 * Strips static override values that equal the value underneath them from an
 * OnDiskState: the prop default, or for a non-default variant the default
 * variant's own override when it has one.
 *
 * A sheet's override of a shared prop is always kept, whatever it equals: it is
 * what stops the sheet from following later changes to the shared value. The
 * shared values themselves have no prop config of their own, so they are kept too.
 */
export function stripDefaultPropValuesFromOnDiskState(
  state: OnDiskState,
  getConfig: ObjectPropConfigLookup,
  getSharedLink?: SharedLinkLookup,
): OnDiskState {
  const result = cloneDeep(state)

  for (const [sheetId, sheetState] of Object.entries(result.sheetsById)) {
    if (!sheetState) continue

    const original = state.sheetsById[sheetId as keyof typeof state.sheetsById]

    stripDefaultsFromSheetStaticOverrides(
      sheetState.staticOverrides?.byObject,
      sheetId,
      getConfig,
      original,
      DEFAULT_SEQUENCE_VARIANT,
      getSharedLink,
    )

    if (sheetState.staticOverridesByVariant) {
      for (const [variantId, variantState] of Object.entries(
        sheetState.staticOverridesByVariant,
      )) {
        stripDefaultsFromSheetStaticOverrides(
          variantState?.byObject,
          sheetId,
          getConfig,
          original,
          variantId,
          getSharedLink,
        )
      }
    }
  }

  return result
}
