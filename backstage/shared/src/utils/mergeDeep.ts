import cloneDeep from './cloneDeep'
import isPlainObject from './isPlainObject'
import type {$IntentionalAny, SerializableMap} from './types'

/**
 * A deep copy of `base` with `override` merged into it: key by key in objects,
 * and index by index in arrays. An `undefined` in `override` keeps what `base`
 * has. Like lodash's `merge` on copies of the two.
 */
export default function mergeDeep(
  base: SerializableMap,
  override: SerializableMap | undefined,
): SerializableMap {
  const result = cloneDeep(base)
  if (override) mergeInto(result, override)
  return result
}

function mergeInto(target: $IntentionalAny, source: $IntentionalAny): void {
  for (const key of Object.keys(source)) {
    // As a key of saved JSON, it would lead to `Object.prototype`
    if (key === '__proto__') continue
    const value = source[key]
    const current = target[key]
    if (Array.isArray(value)) {
      mergeInto((target[key] = Array.isArray(current) ? current : []), value)
    } else if (isPlainObject(value)) {
      const into =
        Array.isArray(current) || isPlainObject(current) ? current : {}
      mergeInto((target[key] = into), value)
    } else if (value !== undefined || !(key in target)) {
      target[key] = value
    }
  }
}
