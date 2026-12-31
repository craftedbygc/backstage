import type {$IntentionalAny} from '../types'
import type {BasePrism} from './BasePrism'

/** What finds out which prisms are read: a hot prism that is calculating. */
export interface ICollector {
  /** Called before `prism` is read. Returns what to pass to `_recordValue()`, or -1 if the value isn't needed. */
  _collect(prism: BasePrism<$IntentionalAny>): number
  /** Called with the value that was read. */
  _recordValue(slot: number, value: unknown): void
}

type IMechanism = {
  /**
   * The prism that is calculating, unless its reads don't count. Whoever changes this puts the previous one back
   * afterwards, so it needs no stack.
   */
  collector: ICollector | undefined
  /**
   * The cold prisms that remember their value. There is only a list while a cold prism is read: prisms that share a
   * dependency would otherwise calculate it once each, and that one its own dependencies, and so on.
   */
  coldPass: Array<{_forgetColdValue(): void}> | undefined
  /** Goes up whenever a cold value that is being calculated may be outdated by the time it's done. */
  changes: number
}

/**
 * All the copies of dataverse on a page share this, so that the prisms of one can depend on those of another. The
 * global has to be renamed when this, or what prisms call on each other, changes.
 */
export const mechanism: IMechanism = ((
  globalThis as $IntentionalAny
).__dataverse_discoveryMechanism_v2 ??= {
  collector: undefined,
  coldPass: undefined,
  changes: 0,
} satisfies IMechanism)

/** Runs `fn` without its reads becoming dependencies of the prism that is calculating. */
export function untracked<T>(fn: () => T): T {
  const previous = mechanism.collector
  mechanism.collector = undefined
  try {
    return fn()
  } finally {
    mechanism.collector = previous
  }
}

/** Has to be called when something that prisms depend on changes. */
export function forgetColdValues() {
  mechanism.changes++
  const {coldPass} = mechanism
  if (coldPass === undefined || coldPass.length === 0) return
  for (const prism of coldPass) prism._forgetColdValue()
  coldPass.length = 0
}
