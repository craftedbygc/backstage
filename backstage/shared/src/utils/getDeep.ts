import type {PathToProp} from './addresses'
import type {$IntentionalAny, SerializableValue} from './types'

/**
 * Returns the value at `path` of `v`.
 *
 * Example:
 * ```ts
 * getDeep({a: {b: 1}}, ['a', 'b']) // 1
 * getDeep({a: {b: 1}}, ['a', 'c']) // undefined
 * getDeep({a: {b: 1}}, []) // {a: {b: 1}}
 * getDeep('hello', []) // 'hello''
 * getDeep('hello', ['a']) // undefined
 * ```
 */
export default function getDeep(
  v: SerializableValue,
  path: PathToProp,
): unknown {
  // Not lodash's get(): `controls` uses this, and visitors download it.
  let value = v as $IntentionalAny
  for (const key of path) value = value?.[key]
  return value
}
