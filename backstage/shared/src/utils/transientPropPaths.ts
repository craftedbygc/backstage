import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {
  HistoricPositionalSequence,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import removePathFromObject from '@unseenco/backstage-shared/utils/removePathFromObject'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import cloneDeep from '@unseenco/backstage-shared/utils/cloneDeep'
import mapValues from './mapValues'
import {mergeOverrides} from './mergeOverrides'

export type TransientPropPath = string | readonly (string | number)[]

/** Same path format as {@link TransientPropPath}. */
export type StaticPropPath = TransientPropPath

/**
 * Parses a sheet-object prop path from either dot-notation string or PathToProp array.
 */
export function parseTransientPropPath(input: TransientPropPath): PathToProp {
  if (typeof input === 'string') {
    if (input.length === 0) {
      throw new Error(
        `Transient prop path cannot be an empty string. Use a dot-separated path like "foo.bar".`,
      )
    }
    return input.split('.')
  }
  return [...input]
}

/**
 * Returns true if `path` equals or is a descendant of any prefix in `prefixes`.
 */
export function isPathUnderTransientPrefix(
  path: PathToProp,
  prefixes: ReadonlySet<PathToProp_Encoded>,
): boolean {
  for (let i = 1; i <= path.length; i++) {
    const prefix = path.slice(0, i)
    if (prefixes.has(encodePathToProp(prefix))) {
      return true
    }
  }
  return false
}

export const arePropPathsEqual = (
  a: ReadonlySet<PathToProp_Encoded>,
  b: ReadonlySet<PathToProp_Encoded>,
): boolean => a.size === b.size && [...a].every((path) => b.has(path))

/**
 * Normalizes prop paths for a sheet.object() option, validates against config.
 */
function normalizePropPaths(
  paths: readonly TransientPropPath[] | undefined,
  config: PropTypeConfig,
  objectKeyForError: string,
  optionName: 'transient' | 'static' | 'shared.local',
): ReadonlySet<PathToProp_Encoded> {
  if (!paths || paths.length === 0) {
    return new Set()
  }

  const result = new Set<PathToProp_Encoded>()

  for (const rawPath of paths) {
    const pathToProp = parseTransientPropPath(rawPath)

    if (process.env.NODE_ENV !== 'production') {
      const propConfig = getPropConfigByPath(config, pathToProp)
      if (!propConfig) {
        throw new Error(
          `sheet.object("${objectKeyForError}", ..., { ${optionName}: [...] }): ` +
            `path ${JSON.stringify(
              rawPath,
            )} does not match any prop in the object's config.`,
        )
      }
    }

    result.add(encodePathToProp(pathToProp))
  }

  return result
}

/**
 * Normalizes transient prop paths, validates them against the object config,
 * and returns an encoded set for fast lookup.
 */
export function normalizeTransientPropPaths(
  paths: readonly TransientPropPath[] | undefined,
  config: PropTypeConfig,
  objectKeyForError: string,
): ReadonlySet<PathToProp_Encoded> {
  return normalizePropPaths(paths, config, objectKeyForError, 'transient')
}

/**
 * Normalizes static prop paths, validates them against the object config,
 * and returns an encoded set for fast lookup.
 */
export function normalizeStaticPropPaths(
  paths: readonly StaticPropPath[] | undefined,
  config: PropTypeConfig,
  objectKeyForError: string,
): ReadonlySet<PathToProp_Encoded> {
  return normalizePropPaths(paths, config, objectKeyForError, 'static')
}

/**
 * Normalizes the prop paths a shared object keeps per sheet, validates them
 * against the object config, and returns an encoded set for fast lookup.
 */
export function normalizeLocalPropPaths(
  paths: readonly TransientPropPath[] | undefined,
  config: PropTypeConfig,
  objectKeyForError: string,
): ReadonlySet<PathToProp_Encoded> {
  return normalizePropPaths(paths, config, objectKeyForError, 'shared.local')
}

/**
 * Removes all values at paths under any of the given transient prefixes.
 */
export function stripTransientPathsFromSerializableMap(
  map: SerializableMap,
  prefixes: ReadonlySet<PathToProp_Encoded>,
): SerializableMap {
  if (prefixes.size === 0) {
    return map
  }

  const result = mergeOverrides(map, undefined)

  for (const encodedPrefix of prefixes) {
    const path = JSON.parse(encodedPrefix as string) as PathToProp
    removePathFromObject(result, path)
  }

  return result
}

function stripTransientPathsFromSequenceTracks(
  sequence: HistoricPositionalSequence | undefined,
  objectKey: ObjectAddressKey,
  prefixes: ReadonlySet<PathToProp_Encoded>,
) {
  if (!sequence || prefixes.size === 0) return

  const objectTracks = sequence.tracksByObject?.[objectKey]
  if (!objectTracks) return

  for (const [encodedPath, trackId] of Object.entries(
    objectTracks.trackIdByPropPath,
  )) {
    if (typeof trackId !== 'string') continue
    const path = JSON.parse(encodedPath) as PathToProp
    if (isPathUnderTransientPrefix(path, prefixes)) {
      delete objectTracks.trackIdByPropPath[encodedPath as PathToProp_Encoded]
      delete objectTracks.trackData[trackId]
    }
  }

  if (objectTracks.unsequencedPropPaths) {
    objectTracks.unsequencedPropPaths =
      objectTracks.unsequencedPropPaths.filter(
        (encodedPath) =>
          !isPathUnderTransientPrefix(
            JSON.parse(encodedPath) as PathToProp,
            prefixes,
          ),
      )
  }
}

/**
 * Removes sequence track data for paths under the given prefixes.
 * Does not modify static overrides.
 */
export function stripSequenceTracksForPathsFromObjectInSheetState(
  sheetState: SheetState_Historic,
  objectKey: ObjectAddressKey,
  prefixes: ReadonlySet<PathToProp_Encoded>,
): void {
  if (prefixes.size === 0) return

  stripTransientPathsFromSequenceTracks(
    sheetState.sequence,
    objectKey,
    prefixes,
  )

  if (sheetState.sequencesById) {
    for (const sequence of Object.values(sheetState.sequencesById)) {
      stripTransientPathsFromSequenceTracks(sequence, objectKey, prefixes)
    }
  }
}

/**
 * Collects top-level prop path prefixes present in historic (or ahistoric-shaped)
 * sheet state for an object but missing from the given config. Used when
 * reconfigure drops props so leftover statics/tracks can be stripped.
 */
export function getOrphanedTopLevelPropPathEncodings(
  config: PropTypeConfig,
  sheetState: {
    staticOverrides?: {
      byObject?: Partial<Record<ObjectAddressKey, SerializableMap | undefined>>
    }
    staticOverridesByVariant?: Partial<
      Record<
        string,
        | {
            byObject?: Partial<
              Record<ObjectAddressKey, SerializableMap | undefined>
            >
          }
        | undefined
      >
    >
    sequence?: HistoricPositionalSequence
    sequencesById?: Partial<
      Record<string, HistoricPositionalSequence | undefined>
    >
  },
  objectKey: ObjectAddressKey,
): ReadonlySet<PathToProp_Encoded> {
  const validTopKeys = new Set<string>()
  if (config.type === 'compound') {
    for (const key of Object.keys(config.props)) {
      validTopKeys.add(key)
    }
  }

  const orphaned = new Set<PathToProp_Encoded>()

  const considerTopKey = (key: string) => {
    if (!validTopKeys.has(key)) {
      orphaned.add(encodePathToProp([key]))
    }
  }

  const staticOverrides = sheetState.staticOverrides?.byObject?.[objectKey]
  if (staticOverrides) {
    for (const key of Object.keys(staticOverrides)) {
      considerTopKey(key)
    }
  }

  if (sheetState.staticOverridesByVariant) {
    for (const variantOverrides of Object.values(
      sheetState.staticOverridesByVariant,
    )) {
      const objOverrides = variantOverrides?.byObject?.[objectKey]
      if (objOverrides) {
        for (const key of Object.keys(objOverrides)) {
          considerTopKey(key)
        }
      }
    }
  }

  const considerTracks = (sequence: HistoricPositionalSequence | undefined) => {
    const objectTracks = sequence?.tracksByObject?.[objectKey]
    if (!objectTracks) return
    for (const encodedPath of Object.keys(objectTracks.trackIdByPropPath)) {
      try {
        const path = JSON.parse(encodedPath) as PathToProp
        if (path.length === 0) continue
        if (!getPropConfigByPath(config, path)) {
          considerTopKey(String(path[0]))
        }
      } catch {
        // ignore malformed path keys
      }
    }
  }

  considerTracks(sheetState.sequence)
  if (sheetState.sequencesById) {
    for (const sequence of Object.values(sheetState.sequencesById)) {
      considerTracks(sequence)
    }
  }

  return orphaned
}

/**
 * Copies the parts of `sheetState` that the strip functions here mutate for the
 * given object, so the original stays as it is. Everything else is shared.
 */
export function copySheetStateForObject(
  sheetState: SheetState_Historic,
  objectKey: ObjectAddressKey,
): SheetState_Historic {
  const copySequence = <S extends HistoricPositionalSequence | undefined>(
    sequence: S,
  ): S => {
    const tracks = sequence?.tracksByObject?.[objectKey]
    if (!sequence || !tracks) return sequence
    return {
      ...sequence,
      tracksByObject: {
        ...sequence.tracksByObject,
        [objectKey]: {
          ...tracks,
          trackIdByPropPath: {...tracks.trackIdByPropPath},
          trackData: {...tracks.trackData},
        },
      },
    }
  }

  const copy = {...sheetState}
  if (copy.staticOverrides?.byObject?.[objectKey]) {
    copy.staticOverrides = {
      ...copy.staticOverrides,
      byObject: {...copy.staticOverrides.byObject},
    }
  }
  if (copy.staticOverridesByVariant) {
    copy.staticOverridesByVariant = mapValues(
      copy.staticOverridesByVariant,
      (overrides) =>
        overrides?.byObject[objectKey]
          ? {...overrides, byObject: {...overrides.byObject}}
          : overrides,
    )
  }
  if (copy.sequence) copy.sequence = copySequence(copy.sequence)
  if (copy.sequencesById) {
    copy.sequencesById = mapValues(copy.sequencesById, copySequence)
  }
  return copy
}

/**
 * Removes transient prop data from historic state for a single object.
 * Mutates `sheetState` in place.
 */
export function stripTransientPropsFromObjectInSheetState(
  sheetState: SheetState_Historic,
  objectKey: ObjectAddressKey,
  prefixes: ReadonlySet<PathToProp_Encoded>,
): void {
  if (prefixes.size === 0) return

  const byObject = sheetState.staticOverrides?.byObject
  const staticOverrides = byObject?.[objectKey]
  if (staticOverrides && byObject) {
    byObject[objectKey] = stripTransientPathsFromSerializableMap(
      staticOverrides,
      prefixes,
    )
  }

  if (sheetState.staticOverridesByVariant) {
    for (const variantOverrides of Object.values(
      sheetState.staticOverridesByVariant,
    )) {
      const objOverrides = variantOverrides?.byObject[objectKey]
      if (objOverrides) {
        variantOverrides!.byObject[objectKey] =
          stripTransientPathsFromSerializableMap(objOverrides, prefixes)
      }
    }
  }

  stripTransientPathsFromSequenceTracks(
    sheetState.sequence,
    objectKey,
    prefixes,
  )

  if (sheetState.sequencesById) {
    for (const sequence of Object.values(sheetState.sequencesById)) {
      stripTransientPathsFromSequenceTracks(sequence, objectKey, prefixes)
    }
  }
}

/**
 * Whether `stripTransientPropsFromObjectInSheetState()` would remove anything. A page with many objects has nothing to
 * remove most of the time, and copying the sheet's state for each of them adds up.
 */
export function hasTransientPropsOfObjectInSheetState(
  sheetState: SheetState_Historic,
  objectKey: ObjectAddressKey,
  prefixes: ReadonlySet<PathToProp_Encoded>,
): boolean {
  if (prefixes.size === 0) return false
  const isUnderPrefix = (encodedPath: string) =>
    isPathUnderTransientPrefix(JSON.parse(encodedPath) as PathToProp, prefixes)

  const statics = [
    sheetState.staticOverrides,
    ...Object.values(sheetState.staticOverridesByVariant ?? {}),
  ].map((overrides) => overrides?.byObject?.[objectKey])
  if (statics.some((map) => map && hasAnyPath(map, prefixes))) return true

  return [
    sheetState.sequence,
    ...Object.values(sheetState.sequencesById ?? {}),
  ].some((sequence) => {
    const tracks = sequence?.tracksByObject?.[objectKey]
    return (
      tracks &&
      (Object.keys(tracks.trackIdByPropPath).some(isUnderPrefix) ||
        tracks.unsequencedPropPaths?.some(isUnderPrefix))
    )
  })
}

/** Whether `map` has a value at any of the paths. */
export function hasAnyPath(
  map: SerializableMap,
  paths: ReadonlySet<PathToProp_Encoded>,
): boolean {
  for (const encodedPath of paths) {
    let value: unknown = map
    const isThere = (JSON.parse(encodedPath) as PathToProp).every((key) => {
      if (typeof value !== 'object' || value === null || !(key in value)) {
        return false
      }
      value = (value as Record<string, unknown>)[key]
      return true
    })
    if (isThere) return true
  }
  return false
}

type TransientPropPathsLookup = (
  sheetId: string,
  objectKey: ObjectAddressKey,
) => ReadonlySet<PathToProp_Encoded> | undefined

const transientPropPathsRegistry = new Map<
  string,
  ReadonlySet<PathToProp_Encoded>
>()

function transientPropPathsRegistryKey(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
): string {
  return `${projectId}\0${sheetId}\0${objectKey}`
}

export function registerObjectTransientPropPaths(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
  paths: ReadonlySet<PathToProp_Encoded>,
): void {
  const key = transientPropPathsRegistryKey(projectId, sheetId, objectKey)
  if (paths.size === 0) {
    transientPropPathsRegistry.delete(key)
  } else {
    transientPropPathsRegistry.set(key, paths)
  }
}

function lookupObjectTransientPropPaths(
  projectId: string,
  sheetId: string,
  objectKey: ObjectAddressKey,
): ReadonlySet<PathToProp_Encoded> | undefined {
  return transientPropPathsRegistry.get(
    transientPropPathsRegistryKey(projectId, sheetId, objectKey),
  )
}

export function createTransientPropPathsLookup(
  projectId: string,
): TransientPropPathsLookup {
  return (sheetId, objectKey) =>
    lookupObjectTransientPropPaths(projectId, sheetId, objectKey)
}

/**
 * Strips all transient prop data from an OnDiskState.
 */
export function stripTransientPropsFromOnDiskState(
  state: OnDiskState,
  getTransientPaths: TransientPropPathsLookup,
): OnDiskState {
  const result = cloneDeep(state)

  for (const [sheetId, sheetState] of Object.entries(result.sheetsById)) {
    if (!sheetState) continue

    const objectKeys = new Set<ObjectAddressKey>()

    for (const key of Object.keys(sheetState.staticOverrides?.byObject ?? {})) {
      objectKeys.add(key as ObjectAddressKey)
    }

    if (sheetState.sequence?.tracksByObject) {
      for (const key of Object.keys(sheetState.sequence.tracksByObject)) {
        objectKeys.add(key as ObjectAddressKey)
      }
    }

    if (sheetState.sequencesById) {
      for (const sequence of Object.values(sheetState.sequencesById)) {
        if (!sequence?.tracksByObject) continue
        for (const key of Object.keys(sequence.tracksByObject)) {
          objectKeys.add(key as ObjectAddressKey)
        }
      }
    }

    for (const objectKey of objectKeys) {
      const prefixes = getTransientPaths(sheetId, objectKey)
      if (!prefixes || prefixes.size === 0) continue
      stripTransientPropsFromObjectInSheetState(sheetState, objectKey, prefixes)
    }
  }

  return result
}
