/**
 * A set of objects that is only made once there are two of them, for the collections that rarely hold more than one:
 * the dependents of a prism, and what listens to one path of an atom.
 */
export type OneOrMany<T extends object> = undefined | T | Set<T>

/** Returns the collection with `item` in it. */
export function addTo<T extends object>(
  items: OneOrMany<T>,
  item: T,
): OneOrMany<T> {
  if (items === undefined || items === item) return item
  if (items instanceof Set) return items.add(item)
  return new Set([items, item])
}

/** Returns the collection without `item`, or `undefined` if nothing is left. */
export function removeFrom<T extends object>(
  items: OneOrMany<T>,
  item: T,
): OneOrMany<T> {
  if (items instanceof Set) {
    items.delete(item)
    return items.size > 0 ? items : undefined
  }
  return items === item ? undefined : items
}
