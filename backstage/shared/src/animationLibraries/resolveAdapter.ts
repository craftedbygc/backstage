import {gsapAdapter} from './gsapAdapter'
import type {AnimationLibraryAdapter} from './types'

/** Registry and scroll-trigger entries without an adapter belong to GSAP. */
export function adapterForEntry(
  entry: {adapter?: AnimationLibraryAdapter} | undefined,
): AnimationLibraryAdapter {
  return entry?.adapter ?? gsapAdapter
}
