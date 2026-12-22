import {prism} from '@unseenco/backstage/dataverse'
import deepEqual from 'fast-deep-equal'

/**
 * Runs `fn` in a prism of its own and returns its value. Call it inside another
 * prism to read broad state, such as a whole sheet, for a small answer: the
 * outer prism then reruns only when the answer changes, not on every edit.
 *
 * While the answer stays deeply equal, the same reference is returned.
 */
export function stableVal<T>(key: string, fn: () => T, deps: unknown[]): T {
  return prism
    .memo(
      key,
      () => {
        let last: T
        return prism(() => {
          const next = fn()
          if (!deepEqual(last, next)) last = next
          return last
        })
      },
      deps,
    )
    .getValue()
}
