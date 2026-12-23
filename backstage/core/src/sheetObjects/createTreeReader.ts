import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'

export type Reader<Args extends unknown[], V> = (...args: Args) => V

type PropReader<Args extends unknown[]> = Reader<
  Args,
  SerializableValue | undefined
>

/** Reads several values into an object. Returns the same object as the last time if none of them changed. */
function createMapReader<Args extends unknown[]>(
  readers: Map<string, PropReader<Args>>,
): Reader<Args, SerializableMap> {
  const entries = [...readers]
  let last: SerializableMap | undefined
  return (...args) => {
    const next: SerializableMap = {}
    let changed = !last
    for (const [key, read] of entries) {
      const value = (next[key] = read(...args))
      if (!changed && value !== last![key]) changed = true
    }
    if (changed) last = next
    return last!
  }
}

/** Creates a function that reads the values of all the given props at once, as one nested object. */
export default function createTreeReader<Args extends unknown[]>(
  props: Iterable<{path: PathToProp; read: PropReader<Args>}>,
): Reader<Args, SerializableMap> {
  type Tree = Map<string, Tree | PropReader<Args>>
  const root: Tree = new Map()

  for (const {path, read} of props) {
    const parentPath = path.map(String)
    const lastKey = parentPath.pop()!
    let parent = root
    for (const key of parentPath) {
      let child = parent.get(key) as Tree | undefined
      if (!child) parent.set(key, (child = new Map()))
      parent = child
    }
    parent.set(lastKey, read)
  }

  const toReader = (tree: Tree): Reader<Args, SerializableMap> =>
    createMapReader(
      new Map(
        [...tree].map(([key, node]) => [
          key,
          node instanceof Map ? toReader(node) : node,
        ]),
      ),
    )
  return toReader(root)
}
