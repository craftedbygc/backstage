/** Like lodash's `mapValues`, without the 4 KB of iteratee code it brings. */
export default function mapValues<T extends {}, Result>(
  object: T,
  fn: (value: T[keyof T]) => Result,
): {[K in keyof T]: Result} {
  return Object.fromEntries(
    Object.entries(object).map(([key, value]) => [key, fn(value)]),
  ) as {[K in keyof T]: Result}
}
