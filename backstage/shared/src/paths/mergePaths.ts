/** Carrying changes from one version of a path over to another, by point and look key. */
import type {PathLookKey, PathPoint, PathValue} from './pathValue'

type Item = {id: string}

const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * Puts `item` into `list` in place of the one with its id. A new one goes after
 * the item it comes after in `reference`, or the nearest before that one that
 * `list` has.
 */
export function placeLike<T extends Item>(
  list: ReadonlyArray<T>,
  item: T,
  reference: ReadonlyArray<Item>,
): T[] {
  if (list.some(({id}) => id === item.id)) {
    return list.map((other) => (other.id === item.id ? item : other))
  }
  let index = reference.findIndex(({id}) => id === item.id)
  let at = -1
  while (--index >= 0 && at < 0) {
    at = list.findIndex(({id}) => id === reference[index].id)
  }
  return [...list.slice(0, at + 1), item, ...list.slice(at + 1)]
}

function mergeList<T extends Item>(base: T[], next: T[], onto: T[]): T[] {
  let result = onto.filter(
    ({id}) => next.some((n) => n.id === id) || !base.some((b) => b.id === id),
  )
  for (const item of next) {
    const before = base.find(({id}) => id === item.id)
    if (!same(before, item)) result = placeLike(result, item, next)
  }
  return result
}

/** Makes the changes from `base` to `next` in `onto`. */
export function applyPathChanges(
  base: PathValue,
  next: PathValue,
  onto: PathValue,
): PathValue {
  const settings = {...onto} as Record<string, unknown>
  for (const [key, value] of Object.entries(next)) {
    if (!same((base as Record<string, unknown>)[key], value)) {
      settings[key] = value
    }
  }
  return {
    ...(settings as PathValue),
    points: mergeList<PathPoint>(base.points, next.points, onto.points),
    look: mergeList<PathLookKey>(base.look, next.look, onto.look),
  }
}
