import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {AnimationLibraryAdapter, AnimationLibraryChild} from './types'

/** Snapshots the direct children of a timeline, as stored on a clip. Empty for a tween. */
export function introspectTimelineChildren(
  adapter: AnimationLibraryAdapter,
  animation: unknown,
): GsapTimelineChildClip[] {
  return adapter
    .readChildren(animation)
    .map(({childId, label, localStart, localDuration}) => ({
      childId,
      label,
      localStart,
      localDuration,
    }))
}

/** childId → live child instance, aligned with {@link introspectTimelineChildren}. */
export function linkTimelineChildren(
  adapter: AnimationLibraryAdapter,
  animation: unknown,
): Map<string, unknown> {
  return new Map(
    adapter.readChildren(animation).map((c) => [c.childId, c.animation]),
  )
}

/**
 * `childById`, unless it holds the children of an earlier build of the timeline (see
 * `onRebuildTimeline`): then the children with the same ids in this one.
 *
 * @param children - The timeline's current children.
 */
export function childrenOfThisBuild(
  children: ReadonlyArray<AnimationLibraryChild>,
  childById: ReadonlyMap<string, unknown>,
): ReadonlyMap<string, unknown> {
  const linked = new Set(childById.values())
  return children.length === 0 || children.some((c) => linked.has(c.animation))
    ? childById
    : new Map(children.map((c) => [c.childId, c.animation]))
}
