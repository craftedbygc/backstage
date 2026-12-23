export type Values = Record<string, unknown>

const isObject = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null

/** Colours and assets are one value; everything else is compared per number. */
const isWholeValue = (value: Values): boolean =>
  ('r' in value && 'g' in value && 'b' in value) ||
  (typeof value.type === 'string' && 'id' in value)

function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && isSame(a[key], b[key]))
  )
}

/** What of `next` isn't the same in `previous`. */
export function changesBetween(
  previous: Values,
  next: Values,
): Values | undefined {
  let changes: Values | undefined
  for (const key of Object.keys(next)) {
    const value = next[key]
    const before = previous[key]
    let change: unknown
    if (isObject(value) && isObject(before) && !isWholeValue(value)) {
      change = changesBetween(before, value)
      if (change === undefined) continue
    } else {
      if (key in previous && isSame(before, value)) continue
      change = value
    }
    changes ??= {}
    changes[key] = change
  }
  return changes
}

/** `values` with `changes` in it, as a new object. */
export function mergeChanges(values: Values, changes: Values): Values {
  const result = {...values}
  for (const [key, change] of Object.entries(changes)) {
    const before = result[key]
    result[key] =
      isObject(change) && isObject(before) && !isWholeValue(change)
        ? mergeChanges(before, change)
        : change
  }
  return result
}

/** Equal but for what reading a colour or an angle back from three costs. */
function isClose(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) < 1e-4
  }
  if (isObject(a) && isObject(b)) {
    return Object.keys(a).every((key) => isClose(a[key], b[key]))
  }
  return a === b
}

/**
 * The part of `changes` where `current` still has what was `written`. Leaves
 * out textures, which load asynchronously.
 */
export function untouchedChanges(
  changes: Values | undefined,
  written: Values,
  current: Values,
): Values | undefined {
  let result: Values | undefined
  for (const [key, change] of Object.entries(changes ?? {})) {
    let kept: unknown
    if (change === undefined || (isObject(change) && 'id' in change)) continue
    if (isObject(change) && !isWholeValue(change)) {
      const [before, now] = [written[key], current[key]]
      if (!isObject(before) || !isObject(now)) continue
      kept = untouchedChanges(change, before, now)
    } else if (isClose(written[key], current[key])) {
      kept = change
    }
    if (kept === undefined) continue
    result ??= {}
    result[key] = kept
  }
  return result
}

/**
 * Backstage hands over all of an object's values whenever one of them changes.
 * This keeps the last ones and returns only what is new, so a value the app
 * drives itself (`uTime`, a spinning mesh) isn't written over.
 *
 * Everything counts as new the first time, and when `target` is not the one the
 * last values went to (the app swapped a mesh's material).
 */
export function createChangeTracker(): (
  values: unknown,
  target?: object,
) => Values | undefined {
  let last: Values | undefined
  let lastTarget: object | undefined

  return (values, target) => {
    if (!isObject(values)) return undefined
    const previous = target === lastTarget ? last : undefined
    last = values
    lastTarget = target
    return previous ? changesBetween(previous, values) : values
  }
}

/** Writes the x / y / z / w that `source` has, leaving the others alone. */
export function assignComponents(target: object, source: object): void {
  for (const component of ['x', 'y', 'z', 'w']) {
    const next = (source as Values)[component]
    if (typeof next === 'number' && component in target) {
      ;(target as Values)[component] = next
    }
  }
}
