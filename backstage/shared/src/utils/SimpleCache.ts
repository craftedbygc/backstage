import type {$IntentionalAny} from './types'

/**
 * A basic cache
 */
export default class SimpleCache {
  private readonly _values = new Map<string, unknown>()

  /**
   * get the cache item at `key` or produce it using `producer` and cache _that_.
   *
   * Note that this won't work if you change the producer, like `get(key, producer1); get(key, producer2)`.
   */
  get<T>(key: string, producer: () => T): T {
    if (this.has(key)) {
      return this._values.get(key) as $IntentionalAny
    } else {
      const cachedValue = producer()
      this._values.set(key, cachedValue)
      return cachedValue
    }
  }

  /**
   * Returns true if the cache has an item at `key`.
   */
  has(key: string): boolean {
    return this._values.has(key)
  }
}
