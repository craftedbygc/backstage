import type {$IntentionalAny, VoidFn} from '../types'
import {BasePrism} from './BasePrism'
import type {IDependent, Prism} from './Interface'
import {isPrism} from './Interface'
import {forgetColdValues, mechanism, untracked} from './discoveryMechanism'
import type {ICollector} from './discoveryMechanism'

type ISubscribeFn = (fn: (val: $IntentionalAny) => void) => VoidFn

/** A subscription made by `prism.source()`. */
type ISourceRecord = {
  subscribe: ISubscribeFn
  unsubscribe: VoidFn
  /** The last run (see `PrismInstance._run`) that used this source. */
  run: number
}

const voidFn = () => {}

/** With more dependencies than this, looking one up in a map is faster than going through them. */
const MAX_DEPS_TO_SEARCH = 12

/** How often a prism is brought up to date in a row, if each time changes what it depends on. */
const MAX_UPDATES = 6

/** How often a prism can be read again while it calculates. More than this and it depends on itself. */
const MAX_DEPTH = 50

/** The value of `PrismInstance._staleDep` when there is more than one. */
const severalDeps = {}

class PrismInstance<V> extends BasePrism<V> implements ICollector, IDependent {
  /** Only there while the prism is hot, or remembers a cold value. */
  private _lastValue: undefined | V = undefined
  private _hasColdValue: boolean = false

  /**
   * What the prism depends on, in the order it was first read. Most calculations read the same in the same order as the
   * one before, so `_collect()` rarely has to search. Only there while the prism is hot.
   */
  private _deps: undefined | BasePrism<unknown>[] = undefined
  /** What was read, by index of `_deps`. */
  private _depValues: undefined | unknown[] = undefined
  /** The indexes of `_deps`, if there are many and one of them had to be looked up. */
  private _depIndexes: undefined | Map<BasePrism<unknown>, number> = undefined
  /** How many of `_deps` the calculation under way has read so far. */
  private _depCount: number = 0

  /** The dependency that went stale since the last update started, or `severalDeps`. */
  private _staleDep: undefined | BasePrism<unknown> | typeof severalDeps =
    undefined
  /**
   * Whether the next update has to calculate the value even if no dependency has changed: there is no value yet, or
   * a `prism.source()` or `prism.state()` changed.
   */
  private _mustCalculate: boolean = true
  /**
   * Whether the update under way no longer counts, because the prism turned cold or finished another update meanwhile.
   * What it still reads is not a dependency.
   */
  private _isAbandoned: boolean = false

  /** How many calculations are under way: more than one if the prism is read while it calculates. */
  private _depth: number = 0
  /** Counts the calculations, to know which sources the last one used. */
  private _run: number = 0
  /** Almost every prism has zero or one source, so this is an array rather than a map. */
  private _sources: undefined | ISourceRecord[] = undefined
  private _hotScope: undefined | HotScope = undefined

  constructor(private readonly _fn: () => V) {
    super()
  }

  _read(): V {
    if (this._isFresh) return this._lastValue!
    if (this._depth === MAX_DEPTH) {
      console.error(
        new Error(
          'A prism depends on its own value, so it can never be calculated.',
        ),
      )
      return undefined as $IntentionalAny
    }
    // More than one update only if something that the prism already read changes meanwhile
    for (let i = 0; this.isHot && !this._isFresh; i++) {
      if (i < MAX_UPDATES) this._update()
      else this._giveUp()
    }
    return this.isHot ? this._lastValue! : this._readCold()
  }

  protected _goHot() {
    this._forgetColdValue()
    this._deps = []
    this._depValues = []
    this._read()
  }

  protected _goCold() {
    const deps = this._deps
    const scope = this._hotScope
    const sources = this._sources
    this._lastValue = undefined
    this._deps = this._depValues = this._depIndexes = undefined
    this._staleDep = undefined
    this._mustCalculate = true
    this._isAbandoned = true
    this._hotScope = undefined
    this._sources = undefined
    // They may be based on this prism's state, which is gone, or on its sources, which it won't hear from any more
    forgetColdValues()

    if (deps) {
      for (const dep of deps) {
        // The cleanup of an earlier one can turn this prism hot again. Then it needs the ones that it reads now.
        if (!this._dependsOn(dep)) dep._removeDependent(this)
      }
    }
    scope?.cleanupEffects()
    if (sources) for (const source of sources) cleanUp(source.unsubscribe)
  }

  /**
   * Brings the value up to date, by calculating it if a dependency changed. The prism is fresh afterwards, unless
   * something it depends on changed in the meantime.
   */
  private _update() {
    const staleDep = this._staleDep
    const mustCalculate = this._mustCalculate
    this._staleDep = undefined
    // Until this is done, for whoever reads the prism meanwhile
    this._mustCalculate = true
    this._isAbandoned = false

    if (mustCalculate || this._haveDepsChanged(staleDep)) {
      const value = this._calculate()
      if (!this._isAbandoned) this._lastValue = value
    }
    if (this._isAbandoned) return
    this._mustCalculate = false
    this._isFresh = this._staleDep === undefined
    // If this happened in the middle of another update, that one has nothing to add
    this._isAbandoned = true
  }

  /** Settles for the last value of a prism that keeps changing its own dependencies, until they change again. */
  private _giveUp() {
    // They only tell about their next change once they're read
    for (const dep of [...this._deps!]) dep._read()
    this._staleDep = undefined
    this._isFresh = this.isHot
  }

  /** Freshens the stale dependencies in the order they were read, until one has a new value. */
  private _haveDepsChanged(staleDep: typeof this._staleDep): boolean {
    if (staleDep === undefined) return false
    if (staleDep !== severalDeps) {
      const i = this._indexOfDep(staleDep as BasePrism<unknown>)
      return i !== -1 && this._hasDepChanged(i)
    }
    const deps = this._deps!
    for (let i = 0; i < deps.length && !this._isAbandoned; i++) {
      if (this._hasDepChanged(i)) return true
    }
    return false
  }

  private _hasDepChanged(i: number): boolean {
    const value = this._deps![i]._read()
    return !this._isAbandoned && value !== this._depValues![i]
  }

  private _calculate(): V {
    this._depCount = 0
    this._run++
    const value = this._callFn(this, this)
    if (!this.isHot) {
      // The last dependent left meanwhile, but there may be new effects and sources since then
      this._goCold()
    } else if (!this._isAbandoned) {
      this._dropUnusedDeps()
      this._dropUnusedSources()
    }
    return value
  }

  private _callFn(collector: undefined | ICollector, scope: IHookState): V {
    const previousCollector = mechanism.collector
    const previousHookState = hookState
    mechanism.collector = collector
    hookState = scope
    this._depth++
    let value: V
    try {
      value = this._fn()
    } catch (error) {
      console.error(error)
      // It may not have reached all of its sources, so we keep them until the next successful run.
      if (this._sources) {
        for (const source of this._sources) source.run = this._run
      }
    } finally {
      this._depth--
      mechanism.collector = previousCollector
      hookState = previousHookState
    }
    return value!
  }

  _collect(prism: BasePrism<unknown>): number {
    if (this._isAbandoned) return -1
    const deps = this._deps!
    const next = this._depCount
    if (deps[next] === prism) {
      this._depCount++
    } else {
      const found = this._indexOfDep(prism)
      // It was read before. What counts is the first value, as the prism has to calculate again if it's outdated.
      if (found !== -1 && found < next) return -1

      this._depCount++
      // It takes the place of the one that was read here the last time
      const to = found === -1 ? deps.length : found
      if (to !== next) {
        const moved = deps[next]
        deps[to] = moved
        this._depValues![to] = this._depValues![next]
        this._depIndexes?.set(moved, to)
      }
      deps[next] = prism
      this._depIndexes?.set(prism, next)
      if (found === -1) prism._addDependent(this)
    }
    return next
  }

  _recordValue(slot: number, value: unknown) {
    if (slot !== -1 && !this._isAbandoned) this._depValues![slot] = value
  }

  private _dependsOn(prism: BasePrism<unknown>): boolean {
    return this._deps !== undefined && this._indexOfDep(prism) !== -1
  }

  private _indexOfDep(prism: BasePrism<unknown>): number {
    const deps = this._deps!
    if (deps.length <= MAX_DEPS_TO_SEARCH) return deps.indexOf(prism)
    this._depIndexes ??= new Map(deps.map((dep, i) => [dep, i]))
    return this._depIndexes.get(prism) ?? -1
  }

  private _dropUnusedDeps() {
    const deps = this._deps!
    const values = this._depValues!
    if (deps.length === this._depCount) return
    this._depIndexes = undefined
    // One by one, as an effect of a prism that turns cold may read this one again
    while (deps.length > this._depCount && !this._isAbandoned) {
      values.pop()
      deps.pop()!._removeDependent(this)
    }
  }

  private _dropUnusedSources() {
    const sources = this._sources
    if (sources === undefined) return
    for (let i = sources.length - 1; i >= 0; i--) {
      if (sources[i].run !== this._run) {
        const [source] = sources.splice(i, 1)
        cleanUp(source.unsubscribe)
      }
    }
  }

  _onDependencyStale(dep: Prism<$IntentionalAny>) {
    if (this._staleDep === undefined) this._staleDep = dep as BasePrism<unknown>
    else if (this._staleDep !== dep) this._staleDep = severalDeps
    this._markAsStale()
  }

  /**
   * Makes the prism calculate the next time it's read. Has no effect while it's calculating, so that a source can call
   * back as soon as it's subscribed to.
   */
  forceStale() {
    forgetColdValues()
    this._mustCalculate = true
    this._markAsStale()
    // What a listener read cold may be based on a hot prism that hadn't been told yet
    forgetColdValues()
  }

  private _readCold(): V {
    if (this._hasColdValue) return this._lastValue!

    const isOutermost = mechanism.coldPass === undefined
    const coldPass = (mechanism.coldPass ??= [])
    const {changes} = mechanism
    try {
      const value = this._callFn(undefined, coldScope)
      if (!isOutermost && !this.isHot && changes === mechanism.changes) {
        this._lastValue = value
        this._hasColdValue = true
        coldPass.push(this)
      }
      return value
    } finally {
      if (isOutermost) {
        forgetColdValues()
        mechanism.coldPass = undefined
      }
    }
  }

  _forgetColdValue() {
    if (!this._hasColdValue) return
    this._hasColdValue = false
    this._lastValue = undefined
  }

  /** The scope is made when a hook first needs it, because most prisms have no hooks. */
  getHotScope(): HotScope {
    return (this._hotScope ??= new HotScope(this))
  }

  /**
   * Subscribes to an external source, unless this prism is already subscribed to it. Sources are identified by their
   * `subscribe` function, so a prism can have several of them.
   */
  useSource(subscribe: ISubscribeFn) {
    const sources = (this._sources ??= [])
    for (const source of sources) {
      if (source.subscribe === subscribe) {
        source.run = this._run
        return
      }
    }

    const source = {subscribe, unsubscribe: voidFn, run: this._run}
    // Before subscribing, as that may read this prism, which would subscribe again
    sources.push(source)
    const unsubscribe = untracked(
      () => safelyRun(() => subscribe(() => this.forceStale()), voidFn).value,
    )
    // By now, the prism may be cold, or not use the source any more
    if (this._sources?.includes(source)) source.unsubscribe = unsubscribe
    else cleanUp(unsubscribe)
  }
}

interface PrismScope {
  effect(key: string, cb: () => () => void, deps?: unknown[]): void
  memo<T>(
    key: string,
    fn: () => T,
    deps: undefined | $IntentionalAny[] | ReadonlyArray<$IntentionalAny>,
  ): T
  state<T>(key: string, initialValue: T): [T, (val: T) => void]
  ref<T>(key: string, initialValue: T): IRef<T>
  sub(key: string): PrismScope
  source<V>(subscribe: (fn: (val: V) => void) => VoidFn, getValue: () => V): V
}

class HotScope implements PrismScope {
  constructor(private readonly _prism: PrismInstance<$IntentionalAny>) {}

  // These are created lazily, because there is a scope for every hot prism, and most prisms use none of them.
  private _refs: undefined | Map<string, IRef<unknown>> = undefined
  private _memos: undefined | Map<string, IMemo> = undefined
  private _effects: undefined | Map<string, IEffect> = undefined
  private _subs: undefined | Map<string, HotScope> = undefined

  ref<T>(key: string, initialValue: T): IRef<T> {
    const refs = (this._refs ??= new Map())
    let ref = refs.get(key)
    if (ref === undefined) {
      ref = {current: initialValue}
      refs.set(key, ref)
    }
    return ref as $IntentionalAny as IRef<T>
  }

  effect(key: string, cb: () => () => void, deps?: unknown[]): void {
    const effects = (this._effects ??= new Map())
    let effect = effects.get(key)
    if (effect === undefined) {
      effect = {
        cleanup: voidFn,
        deps: undefined,
        isRunning: false,
      }
      effects.set(key, effect)
    }

    // If it reads this prism, that calculates it again, which must not run it again
    if (!effect.isRunning && depsHaveChanged(effect.deps, deps)) {
      effect.cleanup()

      effect.isRunning = true
      effect.cleanup = untracked(() => safelyRun(cb, voidFn).value)
      effect.isRunning = false
      effect.deps = deps
    }
    /**
     * TODO: we should cleanup dangling effects too.
     * Example:
     * ```ts
     * let i = 0
     * prism(() => {
     *   if (i === 0) prism.effect("this effect will only run once", () => {}, [])
     *   i++
     * })
     * ```
     */
  }

  memo<T>(
    key: string,
    fn: () => T,
    deps: undefined | $IntentionalAny[] | ReadonlyArray<$IntentionalAny>,
  ): T {
    const memos = (this._memos ??= new Map())
    let memo = memos.get(key)
    if (memo === undefined) {
      memo = {
        cachedValue: null,
        // undefined will always indicate "deps have changed", so we set its initial value as such
        deps: undefined,
      }
      memos.set(key, memo)
    }

    if (depsHaveChanged(memo.deps, deps)) {
      memo.cachedValue = untracked(() => safelyRun(fn, undefined).value)
      memo.deps = deps
    }

    return memo.cachedValue as $IntentionalAny as T
  }

  state<T>(key: string, initialValue: T): [T, (val: T) => void] {
    const {value, setValue} = this.memo(
      'state/' + key,
      () => {
        const value = {current: initialValue}
        const setValue = (newValue: T) => {
          value.current = newValue
          this._prism.forceStale()
        }
        return {value, setValue}
      },
      [],
    )

    return [value.current, setValue]
  }

  sub(key: string): HotScope {
    const subs = (this._subs ??= new Map())
    let sub = subs.get(key)
    if (sub === undefined) {
      sub = new HotScope(this._prism)
      subs.set(key, sub)
    }
    return sub
  }

  /** Runs the cleanup functions of the effects of this scope and all of its sub-scopes. */
  cleanupEffects() {
    if (this._subs) {
      for (const sub of this._subs.values()) sub.cleanupEffects()
    }
    if (this._effects) {
      for (const effect of this._effects.values()) cleanUp(effect.cleanup)
      this._effects.clear()
    }
  }

  source<V>(subscribe: (fn: (val: V) => void) => VoidFn, getValue: () => V): V {
    this._prism.useSource(subscribe)
    return getValue()
  }
}

function safelyRun<T, U>(
  fn: () => T,
  returnValueInCaseOfError: U,
): {ok: true; value: T} | {ok: false; value: U} {
  try {
    return {value: fn(), ok: true}
  } catch (error) {
    // Naming this function can allow the error reporter additional context to the user on where this error came from
    setTimeout(function PrismReportThrow() {
      // ensure that the error gets reported, but does not crash the current execution scope
      throw error
    })
    return {value: returnValueInCaseOfError, ok: false}
  }
}

/**
 * Ends an effect or a subscription to a source. This can happen while another prism calculates, which must not come to
 * depend on what `cleanup` reads.
 */
const cleanUp = (cleanup: VoidFn) =>
  untracked(() => safelyRun(cleanup, undefined))

/** Where the hooks of a prism keep their state. A hot prism makes its scope when a hook asks for it. */
type IHookState = PrismScope | PrismInstance<$IntentionalAny>

/** That of the prism that is calculating, if any. */
let hookState: IHookState | undefined

function getScope(): PrismScope | undefined {
  return hookState instanceof PrismInstance
    ? hookState.getHotScope()
    : hookState
}

type IRef<T> = {
  current: T
}

type IEffect = {
  deps: undefined | unknown[]
  cleanup: VoidFn
  isRunning: boolean
}

type IMemo = {
  deps: undefined | unknown[] | ReadonlyArray<unknown>
  cachedValue: unknown
}

/**
 * Just like React's `useRef()`, `prism.ref()` allows us to create a prism that holds a reference to some value.
 * The only difference is that `prism.ref()` requires a key to be passed into it, whlie `useRef()` doesn't.
 * This means that we can call `prism.ref()` in any order, and we can call it multiple times with the same key.
 * @param key - The key for the ref. Should be unique inside of the prism.
 * @param initialValue - The initial value for the ref.
 * @returns `{current: V}` - The ref object.
 *
 * Note that the ref object will always return its initial value if the prism is cold. It'll only record
 * its current value if the prism is hot (and will forget again if the prism goes cold again).
 *
 * @example
 * ```ts
 * const pr = prism(() => {
 *   const ref1 = prism.ref("ref1", 0)
 *   console.log(ref1.current) // will print 0, and if the prism is hot, it'll print the current value
 *   ref1.current++ // changing the current value of the ref
 * })
 * ```
 */
function ref<T>(key: string, initialValue: T): IRef<T> {
  const scope = getScope()
  if (!scope) {
    throw new Error(`prism.ref() is called outside of a prism() call.`)
  }

  return scope.ref(key, initialValue)
}

/**
 * An effect hook, similar to React's `useEffect()`, but is not sensitive to call order by using `key`.
 *
 * @param key - the key for the effect. Should be uniqe inside of the prism.
 * @param cb - the callback function. Requires returning a cleanup function.
 * @param deps - the dependency array
 */
function effect(key: string, cb: () => () => void, deps?: unknown[]): void {
  const scope = getScope()
  if (!scope) {
    throw new Error(`prism.effect() is called outside of a prism() call.`)
  }

  return scope.effect(key, cb, deps)
}

function depsHaveChanged(
  oldDeps: undefined | unknown[] | ReadonlyArray<unknown>,
  newDeps: undefined | unknown[] | ReadonlyArray<unknown>,
): boolean {
  if (oldDeps === undefined || newDeps === undefined) {
    return true
  }

  const len = oldDeps.length
  if (len !== newDeps.length) return true

  for (let i = 0; i < len; i++) {
    if (oldDeps[i] !== newDeps[i]) return true
  }

  return false
}

/**
 * `prism.memo()` works just like React's `useMemo()` hook. It's a way to cache the result of a function call.
 * The only difference is that `prism.memo()` requires a key to be passed into it, whlie `useMemo()` doesn't.
 * This means that we can call `prism.memo()` in any order, and we can call it multiple times with the same key.
 *
 * @param key - The key for the memo. Should be unique inside of the prism
 * @param fn - The function to memoize
 * @param deps - The dependency array. Provide `[]` if you want to the value to be memoized only once and never re-calculated.
 * @returns The result of the function call
 *
 * @example
 * ```ts
 * const pr = prism(() => {
 *  const memoizedReturnValueOfExpensiveFn = prism.memo("memo1", expensiveFn, [])
 * })
 * ```
 */
function memo<T>(
  key: string,
  fn: () => T,
  deps: undefined | $IntentionalAny[] | ReadonlyArray<$IntentionalAny>,
): T {
  const scope = getScope()
  if (!scope) {
    throw new Error(`prism.memo() is called outside of a prism() call.`)
  }

  return scope.memo(key, fn, deps)
}

/**
 * A state hook, similar to react's `useState()`.
 *
 * @param key - the key for the state
 * @param initialValue - the initial value
 * @returns [currentState, setState]
 *
 * @example
 * ```ts
 * import {prism} from 'dataverse'
 *
 * // This prism holds the current mouse position and updates when the mouse moves
 * const mousePositionD = prism(() => {
 *   const [pos, setPos] = prism.state<[x: number, y: number]>('pos', [0, 0])
 *
 *   prism.effect(
 *     'setupListeners',
 *     () => {
 *       const handleMouseMove = (e: MouseEvent) => {
 *         setPos([e.screenX, e.screenY])
 *       }
 *       document.addEventListener('mousemove', handleMouseMove)
 *
 *       return () => {
 *         document.removeEventListener('mousemove', handleMouseMove)
 *       }
 *     },
 *     [],
 *   )
 *
 *   return pos
 * })
 * ```
 */
function state<T>(key: string, initialValue: T): [T, (val: T) => void] {
  const scope = getScope()
  if (!scope) {
    throw new Error(`prism.state() is called outside of a prism() call.`)
  }

  return scope.state(key, initialValue)
}

/**
 * This is useful to make sure your code is running inside a `prism()` call.
 *
 * @example
 * ```ts
 * import {prism} from '@unseenco/backstage/dataverse'
 *
 * function onlyUsefulInAPrism() {
 *   prism.ensurePrism()
 * }
 *
 * prism(() => {
 *   onlyUsefulInAPrism() // will run fine
 * })
 *
 * setTimeout(() => {
 *   onlyUsefulInAPrism() // throws an error
 *   console.log('This will never get logged')
 * }, 0)
 * ```
 */
function ensurePrism(): void {
  const scope = getScope()
  if (!scope) {
    throw new Error(`The parent function is called outside of a prism() call.`)
  }
}

function scope<T>(key: string, fn: () => T): T {
  const parentScope = getScope()
  if (!parentScope) {
    throw new Error(`prism.scope() is called outside of a prism() call.`)
  }
  const subScope = parentScope.sub(key)
  const previousHookState = hookState
  hookState = subScope
  const ret = safelyRun(fn, undefined).value
  hookState = previousHookState
  return ret as $IntentionalAny as T
}

/**
 * Just an alias for `prism.memo(key, () => prism(fn), deps).getValue()`. It creates a new prism, memoizes it, and returns the value.
 * `prism.sub()` is useful when you want to divide your prism into smaller prisms, each of which
 * would _only_ recalculate when _certain_ dependencies change. In other words, it's an optimization tool.
 *
 * @param key - The key for the memo. Should be unique inside of the prism
 * @param fn - The function to run inside the prism
 * @param deps - The dependency array. Provide `[]` if you want to the value to be memoized only once and never re-calculated.
 * @returns The value of the inner prism
 */
function sub<T>(
  key: string,
  fn: () => T,
  deps: undefined | $IntentionalAny[],
): T {
  return memo(key, () => prism(fn), deps).getValue()
}

/**
 * @returns true if the current function is running inside a `prism()` call.
 */
function inPrism(): boolean {
  return hookState !== undefined
}

const possiblePrismToValue = <P extends Prism<$IntentionalAny> | unknown>(
  input: P,
): P extends Prism<infer T> ? T : P => {
  if (isPrism(input)) {
    return input.getValue() as $IntentionalAny
  } else {
    return input as $IntentionalAny
  }
}

/**
 * `prism.source()`  allow a prism to react to changes in some external source (other than other prisms).
 * For example, `Atom.pointerToPrism()` uses `prism.source()` to create a prism that reacts to changes in the atom's value.
 
 * @param subscribe - The prism will call this function as soon as the prism goes hot. This function should return an unsubscribe function function which the prism will call when it goes cold.
 * @param getValue - A function that returns the current value of the external source.
 * @returns The current value of the source
 * 
 * Example:
 * ```ts
 * function prismFromInputElement(input: HTMLInputElement): Prism<string> {
 *   function listen(cb: (value: string) => void) {
 *     const listener = () => {
 *       cb(input.value)
 *     }
 *     input.addEventListener('input', listener)
 *     return () => {
 *       input.removeEventListener('input', listener)
 *     }
 *   }
 *   
 *   function get() {
 *     return input.value
 *   }
 *   return prism(() => prism.source(listen, get))
 * }
 * ```
 */
function source<V>(
  subscribe: (fn: (val: V) => void) => VoidFn,
  getValue: () => V,
): V {
  const scope = getScope()
  if (!scope) {
    throw new Error(`prism.source() is called outside of a prism() call.`)
  }

  return scope.source(subscribe, getValue)
}

type IPrismFn = {
  <T>(fn: () => T): Prism<T>
  ref: typeof ref
  effect: typeof effect
  memo: typeof memo
  ensurePrism: typeof ensurePrism
  state: typeof state
  scope: typeof scope
  sub: typeof sub
  inPrism: typeof inPrism
  source: typeof source
}

/**
 * Creates a prism from the passed function that adds all prisms referenced
 * in it as dependencies, and reruns the function when these change.
 *
 * @param fn - The function to rerun when the prisms referenced in it change.
 */
const prism: IPrismFn = (fn) => {
  return new PrismInstance(fn)
}

class ColdScope implements PrismScope {
  effect(key: string, cb: () => () => void, deps?: unknown[]): void {
    console.warn(`prism.effect() does not run in cold prisms`)
  }
  memo<T>(
    key: string,
    fn: () => T,
    deps: any[] | readonly any[] | undefined,
  ): T {
    return fn()
  }
  state<T>(key: string, initialValue: T): [T, (val: T) => void] {
    return [initialValue, () => {}]
  }
  ref<T>(key: string, initialValue: T): IRef<T> {
    return {current: initialValue}
  }
  sub(key: string): ColdScope {
    return this
  }
  source<V>(subscribe: (fn: (val: V) => void) => VoidFn, getValue: () => V): V {
    // Nothing subscribes to the source, so it won't tell us when it changes. This keeps the prisms that are being
    // calculated, which all depend on it, from remembering their values.
    mechanism.changes++
    return getValue()
  }
}

/** It keeps nothing, so all cold prisms share it. */
const coldScope = new ColdScope()

prism.ref = ref
prism.effect = effect
prism.memo = memo
prism.ensurePrism = ensurePrism
prism.state = state
prism.scope = scope
prism.sub = sub
prism.inPrism = inPrism
prism.source = source

export default prism
