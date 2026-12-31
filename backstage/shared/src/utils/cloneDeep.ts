import isPlainObject from './isPlainObject'
import mapValues from './mapValues'

/**
 * A copy of `value` in which every plain object and array is new. Anything else,
 * such as a class instance or a function, stays the same one: saved values are
 * JSON, and what else a custom prop type gives is only ever replaced whole.
 */
export default function cloneDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cloneDeep) as T
  if (!isPlainObject(value)) return value
  return mapValues(value as {}, cloneDeep) as T
}
