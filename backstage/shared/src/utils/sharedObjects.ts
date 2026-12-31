import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import type {
  ObjectAddressKey,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import {validateAndSanitiseSlashedPathOrThrow} from '@unseenco/backstage-shared/utils/slashedPaths'
import {
  arePropPathsEqual,
  isPathUnderTransientPrefix,
  normalizeLocalPropPaths,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'

/**
 * Reserved sheet id that holds the values of shared objects in project state.
 * It never becomes a sheet: `project.sheet()` rejects it.
 */
export const SHARED_SHEET_ID = '$shared' as SheetId

/** What {@link SHARED_SHEET_ID} is called in Studio. */
export const SHARED_SHEET_LABEL = 'Shared objects'

export function isSharedSheetId(sheetId: string): boolean {
  return sheetId === SHARED_SHEET_ID
}

/** Friendly name for a sheet id read from project state. */
export function sheetDisplayName(sheetId: string): string {
  return isSharedSheetId(sheetId) ? SHARED_SHEET_LABEL : sheetId
}

/** The `shared` option of `sheet.object()`. */
export type SharedObjectOption =
  | boolean
  | string
  | {
      /** The shared object's key. Defaults to the object's own key. */
      key?: string
      /**
       * Prop paths that stay per sheet, in the same format as `transient`.
       */
      local?: readonly TransientPropPath[]
    }

/**
 * Where an object's shared values live. An address rather than a bare key, so
 * the layer doesn't depend on the values being in {@link SHARED_SHEET_ID}.
 */
export type SharedLink = {
  readonly sheetId: SheetId
  readonly objectKey: ObjectAddressKey
  readonly local: ReadonlySet<PathToProp_Encoded>
}

export function normalizeSharedOption(
  option: SharedObjectOption | undefined,
  objectKey: ObjectAddressKey,
  config: PropTypeConfig,
): SharedLink | undefined {
  if (!option) return undefined
  const {key, local} =
    option === true
      ? {key: undefined, local: undefined}
      : typeof option === 'string'
        ? {key: option, local: undefined}
        : option

  return {
    sheetId: SHARED_SHEET_ID,
    objectKey:
      key === undefined
        ? objectKey
        : (validateAndSanitiseSlashedPathOrThrow(
            key,
            `sheet.object(..., {shared})`,
          ) as ObjectAddressKey),
    local: normalizeLocalPropPaths(local, config, objectKey),
  }
}

export const areSharedLinksEqual = (
  a: SharedLink | undefined,
  b: SharedLink | undefined,
): boolean =>
  !a || !b
    ? a === b
    : a.sheetId === b.sheetId &&
      a.objectKey === b.objectKey &&
      arePropPathsEqual(a.local, b.local)

export const isPathLocalToSheet = (link: SharedLink, path: PathToProp) =>
  isPathUnderTransientPrefix(path, link.local)

type SharedLinkLookup = (
  sheetId: string,
  objectKey: ObjectAddressKey,
) => SharedLink | undefined

const sharedLinkRegistry = new Map<string, SharedLink>()

const registryKey = (
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
) => `${projectId}\0${sheetId}\0${objectKey}`

export function registerObjectSharedLink(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
  link: SharedLink | undefined,
): void {
  const key = registryKey(projectId, sheetId, objectKey)
  if (link) sharedLinkRegistry.set(key, link)
  else sharedLinkRegistry.delete(key)
}

export function createSharedLinkLookup(projectId: string): SharedLinkLookup {
  return (sheetId, objectKey) =>
    sharedLinkRegistry.get(registryKey(projectId, sheetId, objectKey))
}
