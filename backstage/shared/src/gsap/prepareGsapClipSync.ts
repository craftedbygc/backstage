import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {gsapClipSyncProgress} from '@unseenco/backstage-shared/sequence/trackData'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import {crossBundleSingleton} from '@unseenco/backstage-shared/utils/crossBundleSingleton'
import {applyTimelineChildTimingToGsap} from './applyTimelineChildTiming'
import {
  createGsapClipEasing,
  gsapClipCycles,
  gsapClipRenderedProgress,
} from './gsapClipTime'
import {getAnimationEntryBySheetAddressKey} from './gsapAnimationRegistry'
import type {GsapAnimationRegistryEntry} from './gsapAnimationRegistry'
import type {GsapClipTiming} from './syncGsapClipProgress'

type PreparedGsapClipSyncItem = {
  readonly entry: GsapAnimationRegistryEntry
  readonly animation: object
  readonly timing: GsapClipTiming
  /** The clip's easing; `undefined` when linear. */
  readonly ease: ((progress: number) => number) | undefined
  readonly cycles: number
  /** Scratch: how much of the clip's time has passed this frame, so the hot loop doesn't allocate. */
  progress: number
  /** Scratch: where that is in the animation (or its cycle), after easing. */
  rendered: number
}

type PreparedGsapClipSyncGroup = {
  /** Sorted by clip start. */
  readonly items: ReadonlyArray<PreparedGsapClipSyncItem>
}

function timelineChildTimingSignature(
  children: ReadonlyArray<GsapTimelineChildClip> | undefined,
): string {
  if (!children?.length) return ''
  return children
    .map((c) => `${c.childId}:${c.localStart}:${c.localDuration}`)
    .join('|')
}

/**
 * Groups registered clips that share any target (directly or through a chain of
 * clips), so they can be applied in an order where the clip that started last
 * writes last. Clips that share nothing are their own group.
 */
export function prepareGsapClipSyncGroups(
  clips: ReadonlyArray<GsapClipTiming>,
): PreparedGsapClipSyncGroup[] {
  const items: PreparedGsapClipSyncItem[] = []
  const targetLists: unknown[][] = []
  for (const clip of clips) {
    const entry = getAnimationEntryBySheetAddressKey(
      clip.sheetObjectAddressKey,
      clip.gsapAnimationId,
    )
    if (!entry?.animation) continue
    items.push({
      entry,
      animation: entry.animation as object,
      timing: clip,
      ease: createGsapClipEasing(clip.ease),
      cycles: gsapClipCycles(clip),
      progress: 0,
      rendered: 0,
    })
    targetLists.push(adapterForEntry(entry).readTargets(entry.animation))
  }

  const parent = items.map((_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!
      i = parent[i]!
    }
    return i
  }
  const firstItemByTarget = new Map<unknown, number>()
  targetLists.forEach((targets, i) => {
    for (const target of targets) {
      const first = firstItemByTarget.get(target)
      if (first === undefined) firstItemByTarget.set(target, i)
      else parent[find(i)] = find(first)
    }
  })

  const byRoot = new Map<number, PreparedGsapClipSyncItem[]>()
  items.forEach((item, i) => {
    const root = find(i)
    const list = byRoot.get(root)
    if (list) list.push(item)
    else byRoot.set(root, [item])
  })
  return [...byRoot.values()].map((list) => ({
    items: list.sort((a, b) => a.timing.start - b.timing.start),
  }))
}

/** What was last rendered on an animation. */
type AppliedState = {
  progress: number
  rendered: number
  timingSignature?: string
}

/**
 * Kept per animation instance and shared by every bundle, because the core bridge,
 * Studio's own sync and Studio's drag preview can all drive the same animation.
 */
function getAppliedStates(): WeakMap<object, AppliedState> {
  return crossBundleSingleton('gsap_appliedClipStates', () => new WeakMap())
}

function applyTimelineTimingIfNeeded(
  entry: GsapAnimationRegistryEntry,
  clip: GsapClipTiming,
  state: AppliedState | undefined,
): string | undefined {
  if (entry.kind !== 'timeline' || !clip.timelineChildren?.length) {
    return undefined
  }
  const signature = timelineChildTimingSignature(clip.timelineChildren)
  if (state?.timingSignature !== signature) {
    applyTimelineChildTimingToGsap(
      adapterForEntry(entry),
      entry.animation,
      clip.timelineChildren,
      entry.timelineChildById,
      entry.onRebuildTimeline,
    )
  }
  return signature
}

function applyClip(
  item: PreparedGsapClipSyncItem,
  states: WeakMap<object, AppliedState>,
): void {
  const {entry, timing: clip, progress, rendered} = item
  const state = states.get(item.animation)
  const timingSignature = applyTimelineTimingIfNeeded(entry, clip, state)
  const adapter = adapterForEntry(entry)
  // A timeline whose children were edited maps the clip onto its saved span.
  const span =
    timingSignature !== undefined
      ? Math.max(
          clip.timelineSpan ?? adapter.readDuration(item.animation),
          0.01,
        )
      : adapter.readDuration(item.animation)
  adapter.seek(item.animation, rendered * span, {
    callbacks: entry.callbacks === true,
  })
  states.set(item.animation, {
    progress,
    rendered,
    timingSignature,
  })
}

/**
 * Applies playhead sync using a precomputed grouping. Clips that share a target
 * fight over its value, so within a group the order matters:
 *
 * - clips at their start go first, latest start first, so the earliest clip's
 *   start value is what remains;
 * - started clips follow in start order, so the most recently started clip
 *   writes last. One that did not change is rendered again after a changed one,
 *   since that write may have overwritten it.
 *
 * Whether a clip has started is decided before its easing, which can hold it near
 * its start for a while.
 *
 * A clip that stays at its start is only rendered there once, so it never writes
 * over the clip that is playing. Groups where nothing changed cost no library
 * calls, unless `force` is set (the clip list changed, so clips may have been
 * added, removed or retimed).
 */
export function syncPreparedGsapClipGroupsAtPosition(
  sequencePosition: number,
  groups: ReadonlyArray<PreparedGsapClipSyncGroup>,
  force = false,
): void {
  const states = getAppliedStates()
  for (const {items} of groups) {
    for (const item of items) {
      item.progress = gsapClipSyncProgress(sequencePosition, item.timing)
      item.rendered = gsapClipRenderedProgress(
        item.ease ? item.ease(item.progress) : item.progress,
        item.cycles,
        item.progress === 1,
      )
    }

    let rewrite = force
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i]!
      if (item.progress !== 0) continue
      if (force || states.get(item.animation)?.progress !== 0) {
        applyClip(item, states)
        rewrite = true
      }
    }
    for (const item of items) {
      if (item.progress === 0) continue
      const state = states.get(item.animation)
      if (
        rewrite ||
        state?.progress !== item.progress ||
        state.rendered !== item.rendered
      ) {
        applyClip(item, states)
        rewrite = true
      }
    }
  }
}
