/**
 * Values of props whose type is made with `types.custom()`. They can be any
 * JSON, so nothing in one tells it apart from the values of a compound, and
 * merging it key by key would mix two values.
 */
const wholeValues = new WeakSet<object>()

/** Marks a value that is only ever replaced whole. Returns it. */
export function markWholeValue<T>(value: T): T {
  if (typeof value === 'object' && value !== null) wholeValues.add(value)
  return value
}

export const isWholeValue = (value: unknown): boolean =>
  Array.isArray(value) ||
  (typeof value === 'object' && value !== null && wholeValues.has(value))
