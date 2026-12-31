import type {Prism} from './prism/Interface'
import type {Pointer} from './pointer'
import {getPointerMeta, getPointerParts} from './pointer'
import {isPointer} from './pointer'
import pointer from './pointer'
import type {$FixMe, $IntentionalAny} from './types'
import updateDeep from './utils/updateDeep'
import {addTo, removeFrom} from './utils/oneOrMany'
import type {OneOrMany} from './utils/oneOrMany'
import {BasePrism} from './prism/BasePrism'
import {forgetColdValues} from './prism/discoveryMechanism'
import {pointerToPrism} from './pointerToPrism'
import type {PointerToPrismProvider} from './pointerToPrism'

type Path = ReadonlyArray<string | number>

/** Any value can be asked for any key. It's `undefined` if there is no such thing. */
const getKey = (value: unknown, key: string | number): unknown =>
  (value as $IntentionalAny)?.[key]

const getIn = (value: unknown, path: Path): unknown => {
  for (const key of path) value = getKey(value, key)
  return value
}

/** The hot prisms of one path of an atom's state, and the scopes of the paths under it. */
class Scope {
  children: undefined | Map<string | number, Scope> = undefined
  /** `pointerToPrism()` makes one prism per pointer, so there is rarely more than one. */
  prisms: OneOrMany<AtomPrism<unknown>> = undefined

  constructor(
    readonly _parent: undefined | Scope,
    /** The key of this scope in `_parent.children`. Only the root scope doesn't have one. */
    readonly _key: undefined | string | number,
  ) {}

  add(prism: AtomPrism<unknown>) {
    this.prisms = addTo(this.prisms, prism)
  }

  remove(prism: AtomPrism<unknown>) {
    this.prisms = removeFrom(this.prisms, prism)
    this._checkForGC()
  }

  /** The scope of a path that starts at this one. */
  getDescendant(path: Path): Scope {
    let scope: Scope = this
    for (const key of path) scope = scope._getOrCreateChild(key)
    return scope
  }

  private _getOrCreateChild(key: string | number) {
    const children = (this.children ??= new Map())
    let child = children.get(key)
    if (!child) {
      child = new Scope(this, key)
      children.set(key, child)
    }
    return child
  }

  /** Removes this scope from its parent if nothing is listening to it or its descendants. */
  private _checkForGC() {
    if (this.prisms !== undefined || this.children !== undefined) return
    const {_parent} = this
    if (!_parent) return
    _parent.children!.delete(this._key!)
    if (_parent.children!.size === 0) {
      _parent.children = undefined
      _parent._checkForGC()
    }
  }
}

/** The prism of the value at a path of an atom. Most prisms are one of these. */
class AtomPrism<V> extends BasePrism<V> {
  private _lastValue: V | undefined = undefined
  /** Only there while the prism is hot. */
  private _scope: Scope | undefined = undefined

  constructor(
    private readonly _atom: Atom<$IntentionalAny>,
    private readonly _rootScope: Scope,
    private readonly _path: Path,
  ) {
    super()
  }

  _read(): V {
    if (this._isFresh) return this._lastValue!
    const value = getIn(this._atom.get(), this._path) as V
    if (this.isHot) {
      this._lastValue = value
      this._isFresh = true
    }
    return value
  }

  protected _goHot() {
    this._scope = this._rootScope.getDescendant(this._path)
    this._scope.add(this)
    this._read()
  }

  protected _goCold() {
    this._scope!.remove(this)
    this._scope = undefined
    this._lastValue = undefined
  }

  onAtomChange() {
    this._markAsStale()
  }
}

/**
 * Wraps an object whose (sub)properties can be individually tracked.
 */
export default class Atom<State> implements PointerToPrismProvider {
  private _currentState: State
  /**
   * @internal
   */
  readonly $$isPointerToPrismProvider = true
  private readonly _rootScope: Scope = new Scope(undefined, undefined)
  private _pointer: Pointer<State> | undefined = undefined
  /**
   * Convenience property that gives you a pointer to the root of the atom.
   *
   * @remarks
   * Equivalent to `pointer({ root: thisAtom, path: [] })`.
   */
  get pointer(): Pointer<State> {
    // Made when it's first needed, because most of the atoms of an object never are listened to
    return (this._pointer ??= pointer({root: this as $FixMe, path: []}))
  }

  get prism(): Prism<State> {
    return pointerToPrism(this.pointer) as $IntentionalAny
  }

  constructor(initialState: State) {
    this._currentState = initialState
  }

  /**
   * Sets the state of the atom.
   *
   * @param newState - The new state of the atom.
   */
  set(newState: State) {
    const oldState = this._currentState
    this._currentState = newState

    this._announce(this._rootScope, oldState, newState)
  }

  get(): State {
    return this._currentState
  }

  /**
   * Returns the value at the given pointer
   *
   * @param pointerOrFn - A pointer to the desired path. Could also be a function returning a pointer
   *
   * Example
   * ```ts
   * const atom = atom({ a: { b: 1 } })
   * atom.getByPointer(atom.pointer.a.b) // 1
   * atom.getByPointer((p) => p.a.b) // 1
   * ```
   */
  getByPointer<S>(
    pointerOrFn: Pointer<S> | ((p: Pointer<State>) => Pointer<S>),
  ): S {
    const pointer = isPointer(pointerOrFn)
      ? pointerOrFn
      : (pointerOrFn as $IntentionalAny)(this.pointer)

    const path = getPointerParts(pointer).path
    return this._getIn(path) as S
  }

  /**
   * Gets the state of the atom at `path`.
   */
  private _getIn(path: Path): unknown {
    return getIn(this.get(), path)
  }

  reduce(fn: (state: State) => State) {
    this.set(fn(this.get()))
  }

  /**
   * Reduces the value at the given pointer
   *
   * @param pointerOrFn - A pointer to the desired path. Could also be a function returning a pointer
   *
   * Example
   * ```ts
   * const atom = atom({ a: { b: 1 } })
   * atom.reduceByPointer(atom.pointer.a.b, (b) => b + 1) // atom.get().a.b === 2
   * atom.reduceByPointer((p) => p.a.b, (b) => b + 1) // atom.get().a.b === 2
   * ```
   */
  reduceByPointer<S>(
    pointerOrFn: Pointer<S> | ((p: Pointer<State>) => Pointer<S>),
    reducer: (s: S) => S,
  ) {
    const pointer = isPointer(pointerOrFn)
      ? pointerOrFn
      : (pointerOrFn as $IntentionalAny)(this.pointer)

    const path = getPointerParts(pointer).path
    const newState = updateDeep(this.get(), path, reducer)
    this.set(newState)
  }

  /**
   * Sets the value at the given pointer
   *
   * @param pointerOrFn - A pointer to the desired path. Could also be a function returning a pointer
   *
   * Example
   * ```ts
   * const atom = atom({ a: { b: 1 } })
   * atom.setByPointer(atom.pointer.a.b, 2) // atom.get().a.b === 2
   * atom.setByPointer((p) => p.a.b, 2) // atom.get().a.b === 2
   * ```
   */
  setByPointer<S>(
    pointerOrFn: Pointer<S> | ((p: Pointer<State>) => Pointer<S>),
    val: S,
  ) {
    this.reduceByPointer(pointerOrFn, () => val)
  }

  /**
   * Sets one key of a state that is a record. Writes to the record itself while nothing listens to the whole of it,
   * so that filling it with n entries doesn't copy it n times.
   *
   * Private because a record that was read before can change under its reader. Core calls it as `atom['_setKey']()`.
   */
  private _setKey<K extends keyof State>(key: K, value: State[K]) {
    const state = this._currentState
    const oldValue = state[key]
    if (oldValue === value) return
    if (this._rootScope.prisms !== undefined) {
      this.set({...state, [key]: value})
      return
    }
    state[key] = value
    this._announce(
      this._rootScope.children?.get(key as string),
      oldValue,
      value,
    )
  }

  /** The same as `_setKey()`, to remove a key. */
  private _deleteKey<K extends keyof State>(key: K) {
    const state = this._currentState
    if (!(key in (state as {}))) return
    const oldValue = state[key]
    if (this._rootScope.prisms !== undefined) {
      const next = {...state}
      delete next[key]
      this.set(next)
      return
    }
    delete state[key]
    this._announce(
      this._rootScope.children?.get(key as string),
      oldValue,
      undefined,
    )
  }

  /** Has to be called after every change of the state, with the scope of what changed, if there is one. */
  private _announce(
    scope: Scope | undefined,
    oldState: unknown,
    newState: unknown,
  ) {
    forgetColdValues()
    if (!scope) return
    this._checkUpdates(scope, oldState, newState)
    // What a listener read cold may be based on a hot prism that hadn't been told yet
    forgetColdValues()
  }

  /** Tells the prisms of `scope`, and of the scopes under it, whose value has changed. */
  private _checkUpdates(scope: Scope, oldState: unknown, newState: unknown) {
    if (oldState === newState) return

    const {prisms} = scope
    if (prisms instanceof Set) {
      for (const prism of prisms) prism.onAtomChange()
    } else {
      prisms?.onAtomChange()
    }

    if (scope.children === undefined) return
    for (const [key, child] of scope.children) {
      this._checkUpdates(child, getKey(oldState, key), getKey(newState, key))
    }
  }

  /**
   * Calls `cb` with the value at `pointer` each time it changes. Returns an unsubscribe function.
   *
   * What the exhaustive guide (`dataverse.test.ts`) makes prisms from by hand.
   */
  private _onPointerValueChange<P>(
    pointer: Pointer<P>,
    cb: (v: P) => void,
  ): () => void {
    const pr = this.pointerToPrism(pointer)
    return pr.onStale(() => cb(pr.getValue()))
  }

  /**
   * Returns a new prism of the value at the provided path.
   *
   * @param pointer - The path to create the prism at.
   *
   * ```ts
   * const pr = atom({ a: { b: 1 } }).pointerToPrism(atom.pointer.a.b)
   * pr.getValue() // 1
   * ```
   */
  pointerToPrism<P>(pointer: Pointer<P>): Prism<P> {
    return new AtomPrism<P>(this, this._rootScope, getPointerMeta(pointer).path)
  }
}
