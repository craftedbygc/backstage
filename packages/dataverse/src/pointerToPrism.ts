import type {Prism} from './prism/Interface'
import type {Pointer, PointerType} from './pointer'
import {getPointerTarget} from './pointer'
import type {PointerTarget} from './pointer'
import type {$IntentionalAny} from './types'

/**
 * Interface for objects that can provide a prism at a certain path.
 */
export interface PointerToPrismProvider {
  /**
   * @internal
   * Future: We could consider using a `Symbol.for("dataverse/PointerToPrismProvider")` as a key here, similar to
   * how {@link Iterable} works for `of`.
   */
  readonly $$isPointerToPrismProvider: true
  /**
   * Returns a prism of the value at the provided pointer.
   */
  pointerToPrism<P>(pointer: Pointer<P>): Prism<P>
}

export function isPointerToPrismProvider(
  val: unknown,
): val is PointerToPrismProvider {
  return (
    typeof val === 'object' &&
    val !== null &&
    (val as $IntentionalAny)['$$isPointerToPrismProvider'] === true
  )
}

/**
 * Returns a prism of the value at the provided pointer. Prisms are
 * cached per pointer.
 *
 * @param pointer - The pointer to return the prism at.
 */

export const pointerToPrism = <P extends PointerType<$IntentionalAny>>(
  pointer: P,
): Prism<P extends PointerType<infer T> ? T : void> => {
  return prismOfTarget(getPointerTarget(pointer)!, pointer) as $IntentionalAny
}

/** `pointerToPrism()`, for a pointer whose target is already known. */
export function prismOfTarget(
  target: PointerTarget,
  pointer: PointerType<$IntentionalAny>,
): Prism<unknown> {
  if (target.prism === undefined) {
    const {root} = target
    if (!isPointerToPrismProvider(root)) {
      throw new Error(
        `Cannot run pointerToPrism() on a pointer whose root is not an PointerToPrismProvider`,
      )
    }
    target.prism = root.pointerToPrism(pointer as $IntentionalAny)
  }
  return target.prism
}
