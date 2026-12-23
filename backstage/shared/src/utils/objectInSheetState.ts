import type {
  CreatedObjectState,
  HistoricPositionalSequence,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  DEFAULT_SEQUENCE_VARIANT,
  defaultEmptySequence,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'

type ObjectTracks = NonNullable<
  HistoricPositionalSequence['tracksByObject'][ObjectAddressKey]
>

/**
 * Everything a sheet's saved state holds for one object, so an object can be
 * compared, copied, restored or deleted whole.
 */
export type ObjectInSheetState = {
  /** Set for an object made in Studio. */
  created?: CreatedObjectState
  values?: SerializableMap
  valuesByVariant?: Record<string, SerializableMap>
  tracksByVariant?: Record<string, ObjectTracks>
  /** The sequence variants that have their own version of the object. */
  variants?: string[]
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** The sheet's sequences by variant, wherever it keeps them. */
const sequencesOf = (
  sheet: Partial<SheetState_Historic>,
): Partial<Record<string, HistoricPositionalSequence>> => ({
  ...(sheet.sequence ? {[DEFAULT_SEQUENCE_VARIANT]: sheet.sequence} : {}),
  ...sheet.sequencesById,
})

const nonEmpty = <T extends object>(o: T): T | undefined =>
  Object.keys(o).length > 0 ? o : undefined

/** What a sheet's state has for an object, copied; undefined if nothing. */
export function readObjectInSheetState(
  sheet: Partial<SheetState_Historic> | undefined,
  objectKey: string,
): ObjectInSheetState | undefined {
  if (!sheet) return undefined
  const key = objectKey as ObjectAddressKey

  const valuesByVariant: Record<string, SerializableMap> = {}
  for (const [variant, overrides] of Object.entries(
    sheet.staticOverridesByVariant ?? {},
  )) {
    const values = overrides?.byObject?.[key]
    if (values) valuesByVariant[variant] = values
  }
  const tracksByVariant: Record<string, ObjectTracks> = {}
  for (const [variant, sequence] of Object.entries(sequencesOf(sheet))) {
    const tracks = sequence?.tracksByObject?.[key]
    if (tracks) tracksByVariant[variant] = tracks
  }
  const variants = Object.entries(sheet.variantObjectOverrides ?? {})
    .filter(([, keys]) => keys?.includes(key))
    .map(([variant]) => variant)
    .sort()

  // Going through JSON also drops the undefined fields.
  return nonEmpty(
    clone<ObjectInSheetState>({
      created: sheet.createdObjects?.[key],
      values: sheet.staticOverrides?.byObject?.[key],
      valuesByVariant: nonEmpty(valuesByVariant),
      tracksByVariant: nonEmpty(tracksByVariant),
      variants: variants.length > 0 ? variants : undefined,
    }),
  )
}

/**
 * Makes a sheet's state (an Immer draft, or any mutable copy) hold exactly
 * `object` under `objectKey`. Undefined removes the object.
 */
export function writeObjectInSheetState(
  sheet: Partial<SheetState_Historic>,
  objectKey: string,
  object: ObjectInSheetState | undefined,
): void {
  const key = objectKey as ObjectAddressKey

  delete sheet.staticOverrides?.byObject?.[key]
  for (const overrides of Object.values(sheet.staticOverridesByVariant ?? {})) {
    delete overrides?.byObject?.[key]
  }
  for (const sequence of [
    sheet.sequence,
    ...Object.values(sheet.sequencesById ?? {}),
  ]) {
    delete sequence?.tracksByObject?.[key]
  }
  for (const [variant, keys] of Object.entries(
    sheet.variantObjectOverrides ?? {},
  )) {
    if (keys?.includes(key)) {
      sheet.variantObjectOverrides![variant] = keys.filter((k) => k !== key)
    }
  }
  const {created, values, valuesByVariant, tracksByVariant, variants} = object
    ? clone(object)
    : ({} as ObjectInSheetState)

  if (created) {
    // Setting it in place keeps its place in the list.
    ;(sheet.createdObjects ??= {})[key] = created
  } else if (sheet.createdObjects) {
    delete sheet.createdObjects[key]
    if (!nonEmpty(sheet.createdObjects)) delete sheet.createdObjects
  }
  if (values) (sheet.staticOverrides ??= {byObject: {}}).byObject[key] = values
  for (const [variant, own] of Object.entries(valuesByVariant ?? {})) {
    const byVariant = (sheet.staticOverridesByVariant ??= {})
    ;(byVariant[variant] ??= {byObject: {}}).byObject[key] = own
  }
  for (const [variant, tracks] of Object.entries(tracksByVariant ?? {})) {
    const sequence =
      sequencesOf(sheet)[variant] ??
      ((sheet.sequencesById ??= {})[variant] = defaultEmptySequence())
    sequence.tracksByObject[key] = tracks
  }
  for (const variant of variants ?? []) {
    const byVariant = (sheet.variantObjectOverrides ??= {})
    byVariant[variant] = [...(byVariant[variant] ?? []), key]
  }
}
