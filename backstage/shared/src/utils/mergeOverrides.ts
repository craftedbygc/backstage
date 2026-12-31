import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {isWholeValue} from './wholeValues'
import type {SerializableMap} from './types'

const isMap = (value: unknown): value is SerializableMap =>
  typeof value === 'object' &&
  value !== null &&
  !isWholeValue(value) &&
  !isPathValue(value)

/**
 * Lays the values of `override` over those of `base`, in new maps that can be
 * changed. A value that is only ever replaced whole, such as a gradient, stays
 * the same object: a clone of it could lose its `toString()`.
 */
export function mergeOverrides(
  base: SerializableMap | undefined,
  override: SerializableMap | undefined,
): SerializableMap {
  const merged: SerializableMap = {}
  for (const layer of [base, override]) {
    if (!layer) continue
    for (const key of Object.keys(layer)) {
      const value = layer[key]
      if (value === undefined) continue
      const below = merged[key]
      merged[key] = isMap(value)
        ? mergeOverrides(isMap(below) ? below : undefined, value)
        : value
    }
  }
  return merged
}
