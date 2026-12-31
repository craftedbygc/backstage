import type {Prism} from './prism/Interface'
import type {$IntentionalAny} from './types'

type PathToProp = Array<string | number>

export type PointerMeta = {
  root: {}
  path: (string | number)[]
}

export type UnindexableTypesForPointer =
  number | string | boolean | null | void | undefined | Function

export type UnindexablePointer = {
  [K in $IntentionalAny]: Pointer<undefined>
}

/**
 * A wrapper type for the type a `Pointer` points to.
 */
export type PointerType<O> = {
  /**
   * Only accessible via the type system.
   * This is a helper for getting the underlying pointer type
   * via the type space.
   */
  $$__pointer_type: O
}

/**
 * The type of {@link Atom} pointers. See {@link pointer|pointer()} for an
 * explanation of pointers.
 *
 * @see Atom
 *
 * @remarks
 * The Pointer type is quite tricky because it doesn't play well with `any` and other inexact types.
 * Here is an example that one would expect to work, but currently doesn't:
 * ```ts
 * declare function expectAnyPointer(pointer: Pointer<any>): void
 *
 * expectAnyPointer(null as Pointer<{}>) // this shows as a type error because Pointer<{}> is not assignable to Pointer<any>, even though it should
 * ```
 *
 * The current solution is to just avoid using `any` with pointer-related code (or type-test it well).
 * But if you enjoy solving typescript puzzles, consider fixing this :)
 * Potentially, [TypeScript variance annotations in 4.7+](https://devblogs.microsoft.com/typescript/announcing-typescript-4-7-beta/#optional-variance-annotations-for-type-parameters)
 * might be able to help us.
 */
export type Pointer<O> = PointerType<O> &
  // `Exclude<O, undefined>` will remove `undefined` from the first type
  // `undefined extends O ? undefined : never` will give us `undefined` if `O` is `... | undefined`
  PointerInner<Exclude<O, undefined>, undefined extends O ? undefined : never>

// By separating the `O` (non-undefined) from the `undefined` or `never`, we
// can properly use `O extends ...` to determine the kind of potential value
// without actually discarding optionality information.
type PointerInner<O, Optional> = O extends UnindexableTypesForPointer
  ? UnindexablePointer
  : unknown extends O
    ? UnindexablePointer
    : O extends (infer T)[]
      ? Pointer<T>[]
      : O extends {}
        ? {
            [K in keyof O]-?: Pointer<O[K] | Optional>
          }
        : UnindexablePointer

/**
 * The property of a pointer that gives its target. Copies of dataverse on the same page read each other's pointers with
 * it, so it needs a new name when {@link PointerTarget} changes shape.
 */
const pointerTargetSymbol = Symbol.for(
  '@unseenco/backstage/dataverse/pointerTarget',
)

/** What a pointer stands for, and what was made from it so far. Every pointer is a proxy of one of these. */
export class PointerTarget implements PointerMeta {
  private _subPointers: Map<string | number, Pointer<unknown>> | undefined =
    undefined
  /** The prism of the value at the pointer, once `pointerToPrism()` has made it. */
  prism: Prism<unknown> | undefined = undefined

  constructor(
    readonly root: {},
    readonly path: PathToProp,
  ) {}

  getSubPointer(prop: string | number): Pointer<unknown> {
    const subPointers = (this._subPointers ??= new Map())
    let subPointer = subPointers.get(prop)
    if (subPointer === undefined) {
      subPointer = pointer({root: this.root, path: [...this.path, prop]})
      subPointers.set(prop, subPointer)
    }
    return subPointer
  }
}

const proxyHandler = {
  get(
    target: PointerTarget,
    prop: string | typeof pointerTargetSymbol,
  ): PointerTarget | Pointer<unknown> {
    return prop === pointerTargetSymbol
      ? target
      : target.getSubPointer(prop as string)
  },
  // Every property of a pointer is a pointer, so whatever walks through the keys of one (`JSON.stringify()`, comparing
  // or cloning objects) would never end if it saw those of the target.
  ownKeys: () => [],
  // Does nothing. Without this, assigning to a prop named `path` would change where the pointer points.
  set: () => true,
}

/** What `p` stands for, or `undefined` if it isn't a pointer. */
export const getPointerTarget = (p: unknown): PointerTarget | undefined =>
  typeof p === 'object' && p !== null
    ? (p as $IntentionalAny)[pointerTargetSymbol]
    : undefined

/**
 * Returns the metadata associated with the pointer. Usually the root object and
 * the path.
 *
 * @param p - The pointer.
 */
export const getPointerMeta = <_>(p: PointerType<_>): PointerMeta =>
  getPointerTarget(p)!

/**
 * Returns the root object and the path of the pointer.
 *
 * @example
 * ```ts
 * const {root, path} = getPointerParts(pointer)
 * ```
 *
 * @param p - The pointer.
 *
 * @returns An object with two properties: `root`-the root object or the pointer, and `path`-the path of the pointer. `path` is an array of the property-chain.
 */
export const getPointerParts = <_>(
  p: Pointer<_>,
): {root: {}; path: PathToProp} => {
  const {root, path} = getPointerMeta(p)
  return {root, path}
}

/**
 * Creates a pointer to a (nested) property of an {@link Atom}.
 *
 * @remarks
 * Pointers are used to make prisms of properties or nested properties of
 * {@link Atom|Atoms}.
 *
 * Pointers also allow easy construction of new pointers pointing to nested members
 * of the root object, by simply using property chaining. E.g. `somePointer.a.b` will
 * create a new pointer that has `'a'` and `'b'` added to the path of `somePointer`.
 *
 * @example
 * ```ts
 * // Here, sum is a prism that updates whenever the a or b prop of someAtom does.
 * const sum = prism(() => {
 *   return val(pointer({root: someAtom, path: ['a']})) + val(pointer({root: someAtom, path: ['b']}));
 * });
 *
 * // Note, atoms have a convenience Atom.pointer property that points to the root,
 * // which you would normally use in this situation.
 * const sum = prism(() => {
 *   return val(someAtom.pointer.a) + val(someAtom.pointer.b);
 * });
 * ```
 *
 * @param args - The pointer parameters.
 *
 * @typeParam O - The type of the value being pointed to.
 */
function pointer<O>(args: {root: {}; path?: Array<string | number>}) {
  return new Proxy(
    new PointerTarget(args.root, args.path ?? []),
    proxyHandler,
  ) as $IntentionalAny as Pointer<O>
}

export default pointer

/**
 * Returns whether `p` is a pointer.
 */
export const isPointer = (p: $IntentionalAny): p is Pointer<unknown> => {
  return getPointerTarget(p) !== undefined
}
