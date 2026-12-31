import type Ticker from '../Ticker'
import type {VoidFn} from '../types'
import {addTo, removeFrom} from '../utils/oneOrMany'
import type {OneOrMany} from '../utils/oneOrMany'
import type {IDependent, Prism} from './Interface'
import {mechanism, untracked} from './discoveryMechanism'

/** Different from every value a prism can have, `undefined` included. */
const noValue = {}

/** The dependent that `prism.onChange()` makes. */
class ChangeListener<V> implements IDependent {
  /** The value that the listener was last called with, so it's only called when that changes. */
  private _lastValue: V | typeof noValue = noValue

  constructor(
    private readonly _prism: BasePrism<V>,
    private readonly _ticker: Ticker,
    private readonly _listener: (v: V) => void,
  ) {}

  _onDependencyStale() {
    // schedule the listener to be called on the next tick, unless
    // we're already on a tick, in which case it'll be called on the current tick.
    this._ticker.onThisOrNextTick(this._refresh)
  }

  call(value: V) {
    this._lastValue = value
    this._listener(value)
  }

  private readonly _refresh = () => {
    const value = this._prism.getValue()
    // if the value hasn't changed, don't call the listener
    if (value !== this._lastValue) this.call(value)
  }

  readonly stop = () => {
    this._prism._removeDependent(this)
    // in case we're scheduled for a tick, cancel that
    this._ticker.offThisOrNextTick(this._refresh)
    this._ticker.offNextTick(this._refresh)
  }
}

/**
 * What all prisms have in common, whether they calculate their value or read it from an atom.
 *
 * A prism is hot while it has dependents. A hot prism is fresh from when its value is read until something that the
 * value depends on changes. Then it's stale, and tells its dependents so, once.
 *
 * Every object on a page has several prisms, and an animation goes through them on every frame. So a prism is a single
 * object, and makes collections and closures only when it needs them.
 */
export abstract class BasePrism<V> implements Prism<V> {
  /**
   * Whether the object is a prism.
   */
  readonly isPrism: true = true

  /**
   * Whether the prism is hot.
   */
  isHot: boolean = false

  /** Whether the last value is still right. Never while the prism is cold. */
  protected _isFresh: boolean = false

  private _dependents: OneOrMany<IDependent> = undefined

  /** Gets the current value, without the prism that is calculating coming to depend on it. */
  abstract _read(): V

  /** Subscribes to whatever the value depends on, and reads it. */
  protected abstract _goHot(): void
  /** Lets go of the value and all that it depends on. */
  protected abstract _goCold(): void

  onChange(
    ticker: Ticker,
    listener: (v: V) => void,
    immediate: boolean = false,
  ): VoidFn {
    const dependent = new ChangeListener(this, ticker, listener)
    this._addDependent(dependent)
    if (immediate) dependent.call(this.getValue())
    return dependent.stop
  }

  /**
   * Calls `callback` every time the prism's state goes from `fresh-\>stale.` Returns an `unsubscribe()` function.
   */
  onStale(callback: () => void): VoidFn {
    const dependent: IDependent = {
      // Whatever the callback reads isn't read by the prism that made this one stale while calculating, if any
      _onDependencyStale: () => untracked(callback),
    }
    this._addDependent(dependent)
    return () => this._removeDependent(dependent)
  }

  /**
   * Keep the prism hot, even if there are no tappers (subscribers).
   */
  keepHot() {
    return this.onStale(() => {})
  }

  /**
   * Add a prism as a dependent of this prism.
   *
   * @param d - The prism to be made a dependent of this prism.
   *
   * @see _removeDependent
   */
  _addDependent(d: IDependent) {
    // Before going hot, as that calculates the value. A dependent that comes and goes meanwhile would turn it cold.
    this._dependents = addTo(this._dependents, d)
    if (this.isHot) return
    this.isHot = true
    this._goHot()
  }

  /**
   * Remove a prism as a dependent of this prism.
   *
   * @param d - The prism to be removed from as a dependent of this prism.
   *
   * @see _addDependent
   */
  _removeDependent(d: IDependent) {
    if (!this.isHot) return
    this._dependents = removeFrom(this._dependents, d)
    if (this._dependents !== undefined) return
    this.isHot = false
    this._isFresh = false
    this._goCold()
  }

  /** Tells the dependents that the value may have changed, unless they know already. */
  protected _markAsStale() {
    if (!this._isFresh) return
    this._isFresh = false
    const dependents = this._dependents
    if (dependents instanceof Set) {
      // This includes the ones that are added meanwhile
      for (const d of dependents) d._onDependencyStale(this)
      return
    }
    dependents?._onDependencyStale(this)
    // It may have added others. If the value wasn't read since then, they won't hear about the next change without this.
    if (!this._isFresh && this._dependents instanceof Set) {
      for (const d of this._dependents) {
        if (d !== dependents) d._onDependencyStale(this)
      }
    }
  }

  /**
   * Gets the current value of the prism. If the value is stale, it causes the prism to freshen.
   */
  getValue(): V {
    /**
     * TODO We should prevent (or warn about) a common mistake users make, which is reading the value of
     * a prism in the body of a react component (e.g. `der.getValue()` (often via `val()`) instead of `useVal()`
     * or `uesPrism()`).
     *
     * Although that's the most common example of this mistake, you can also find it outside of react components.
     * Basically the user runs `der.getValue()` assuming the read is detected by a wrapping prism when it's not.
     *
     * Sometiems the prism isn't even hot when the user assumes it is.
     *
     * We can fix this type of mistake by:
     * 1. Warning the user when they call `getValue()` on a cold prism.
     * 2. Warning the user about calling `getValue()` on a hot-but-stale prism
     *    if `getValue()` isn't called by a known mechanism like a `PrismEmitter`.
     *
     * Design constraints:
     * - This fix should not have a perf-penalty in production. Perhaps use a global flag + `process.env.NODE_ENV !== 'production'`
     *   to enable it.
     * - In the case of `onStale()`, we don't control when the user calls
     *   `getValue()` (as opposed to `onChange()` which calls `getValue()` directly).
     *   Perhaps we can disable the check in that case.
     * - Probably the best place to add this check is right here in this method, where there is no collector unless a
     *   prism is calculating.
     */
    const {collector} = mechanism
    if (collector === undefined) return this._read()
    const slot = collector._collect(this)
    const value = this._read()
    collector._recordValue(slot, value)
    return value
  }
}
