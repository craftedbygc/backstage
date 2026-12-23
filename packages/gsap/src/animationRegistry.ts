import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {GsapTweenLike} from './gsapTypes'
import {
  clearAnimationRegistryForTests as clearSharedAnimationRegistryForTests,
  getAnimationEntry as getSharedAnimationEntry,
  getAnimationEntryForSheetObject as getSharedAnimationEntryForSheetObject,
  listAnimationEntries as listSharedAnimationEntries,
  registerAnimationInRegistry as registerSharedAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsapAdapter} from '@unseenco/backstage-shared/animationLibraries/gsapAdapter'

/** One GSAP animation known to the Backstage registry (created by {@link registerGsapAnimation}). */
export type GsapAnimationRegistryEntry = {
  /** Stable id of the animation on its sheet object. */
  id: string
  /** Human-readable label shown in the Studio outline and sequence clips. */
  label: string
  /** The paused GSAP tween or timeline that Backstage drives. */
  animation: GsapTweenLike
  /** The outline proxy sheet object this animation is bound to. */
  sheetObject?: SheetObject
  /** Clip length used when adding to the sequence (seconds in time mode, percent in page mode). */
  defaultDuration?: number
  /** Rebuilds the timeline when Studio's native child timing edits fail. */
  onRebuildTimeline?: () => GsapTweenLike
  /** Whether the animation's own callbacks run as the playhead moves. */
  callbacks?: boolean
}

/**
 * Low-level: adds an entry to the animation registry. Most code should call
 * {@link registerGsapAnimation} instead, which also creates the outline object.
 */
export function registerAnimationInRegistry(
  entry: GsapAnimationRegistryEntry,
): void {
  registerSharedAnimationInRegistry({
    ...entry,
    animation: entry.animation,
    defaultDuration:
      entry.defaultDuration ??
      defaultClipDuration(entry.animation as GsapTweenLike),
    onRebuildTimeline: entry.onRebuildTimeline,
    callbacks: entry.callbacks,
  })
}

function defaultClipDuration(animation: GsapTweenLike): number {
  return gsapAdapter.readDuration(animation)
}

function toPackageEntry(
  entry: ReturnType<typeof getSharedAnimationEntryForSheetObject>,
): GsapAnimationRegistryEntry | undefined {
  if (!entry || !entry.animation) return undefined
  return {
    id: entry.id,
    label: entry.label,
    animation: entry.animation as GsapTweenLike,
    sheetObject: entry.sheetObject,
    defaultDuration: entry.defaultDuration,
    onRebuildTimeline: entry.onRebuildTimeline as
      (() => GsapTweenLike) | undefined,
    callbacks: entry.callbacks,
  }
}

/**
 * Looks up a registered animation on a sheet object.
 * @param sheetObject - The (internal) sheet object the animation is bound to.
 * @param animationId - Optional animation id; defaults to the object's primary animation.
 * @returns The registry entry, or `undefined` when none is registered.
 */
export function getAnimationEntry(
  sheetObject: SheetObject,
  animationId?: string,
): GsapAnimationRegistryEntry | undefined {
  return toPackageEntry(getSharedAnimationEntry(sheetObject, animationId))
}

/** Looks up a registered animation by its id across all sheets. Returns `undefined` when not found. */
export function getAnimationEntryById(
  id: string,
): GsapAnimationRegistryEntry | undefined {
  return toPackageEntry(
    listSharedAnimationEntries().find((entry) => entry.id === id),
  )
}

/** Returns the registered animation bound to a sheet object, or `undefined` when none is registered. */
export function getAnimationEntryForSheetObject(
  sheetObject: SheetObject,
): GsapAnimationRegistryEntry | undefined {
  return toPackageEntry(getSharedAnimationEntryForSheetObject(sheetObject))
}

/** Lists every registered GSAP animation across all sheets. */
export function listAnimationEntries(): GsapAnimationRegistryEntry[] {
  return listSharedAnimationEntries()
    .filter((e): e is typeof e & {animation: GsapTweenLike} => !!e.animation)
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      animation: entry.animation as GsapTweenLike,
      sheetObject: entry.sheetObject,
    }))
}

export function clearAnimationRegistryForTests(): void {
  clearSharedAnimationRegistryForTests()
}
