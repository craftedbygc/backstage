import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {AnimationLibraryAdapter} from '@unseenco/backstage-shared/animationLibraries/types'
import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SheetAddress} from '@unseenco/backstage-shared/utils/addresses'
import type {SheetInstanceId} from '@unseenco/backstage-shared/utils/ids'
import {isGsapScrollTriggerSheetObjectKey} from './gsapSheetObjectKey'
import {bumpGsapStudioRegistryRevision} from './gsapStudioRegistryRevision'
import {crossBundleSingleton} from '@unseenco/backstage-shared/utils/crossBundleSingleton'

const DEFAULT_SHEET_INSTANCE_ID = 'default' as SheetInstanceId

type GsapScrollTriggerLayout = {
  start: number
  duration: number
}

export type GsapScrollTriggerRegistryEntry = {
  id: string
  label: string
  scrollTrigger: unknown
  /** Library of the linked animation. Absent means GSAP. */
  adapter?: AnimationLibraryAdapter
  /**
   * Set for a scroll observer (Anime.js `onScroll()`): the animation may be
   * missing, and `scrollTrigger` is a live facade that can be unmeasured at first.
   */
  scrollObserver?: boolean
  /** Re-measures the underlying scroll controller before its layout is read again. */
  remeasure?: () => void
  sheetObject?: SheetObject
  layout: GsapScrollTriggerLayout
  kind: 'tween' | 'timeline'
  animationSpanSeconds: number
  timelineChildren: GsapTimelineChildClip[]
}

type RegistryStore = {
  bySheetAddress: Map<string, Map<string, GsapScrollTriggerRegistryEntry>>
}

export function sheetAddressKey(address: SheetAddress): string {
  const sheetInstanceId = address.sheetInstanceId ?? DEFAULT_SHEET_INSTANCE_ID
  return `${address.projectId}|${address.sheetId}|${sheetInstanceId}`
}

function getStore(): RegistryStore {
  return crossBundleSingleton('gsap_scrollTriggerRegistry', () => ({
    bySheetAddress: new Map(),
  }))
}

function getSheetMap(key: string): Map<string, GsapScrollTriggerRegistryEntry> {
  const store = getStore()
  let map = store.bySheetAddress.get(key)
  if (!map) {
    map = new Map()
    store.bySheetAddress.set(key, map)
  }
  return map
}

export function registerScrollTriggerInRegistry(
  sheetKey: string,
  entry: GsapScrollTriggerRegistryEntry,
): 'registered' | 'duplicate' {
  const map = getSheetMap(sheetKey)
  for (const existing of map.values()) {
    if (existing.scrollTrigger === entry.scrollTrigger) {
      return 'duplicate'
    }
    if (existing.id === entry.id) {
      return 'duplicate'
    }
  }
  map.set(entry.id, entry)
  bumpGsapStudioRegistryRevision()
  return 'registered'
}

export function findScrollTriggerEntryByInstance(
  sheetKey: string,
  scrollTrigger: unknown,
): GsapScrollTriggerRegistryEntry | undefined {
  const map = getStore().bySheetAddress.get(sheetKey)
  if (!map) return undefined
  for (const entry of map.values()) {
    if (entry.scrollTrigger === scrollTrigger) {
      return entry
    }
  }
  return undefined
}

export function updateScrollTriggerLayoutInRegistry(
  sheetKey: string,
  id: string,
  patch: Pick<
    GsapScrollTriggerRegistryEntry,
    'layout' | 'timelineChildren' | 'animationSpanSeconds' | 'kind'
  >,
): void {
  const existing = getSheetMap(sheetKey).get(id)
  if (!existing) return
  getSheetMap(sheetKey).set(id, {...existing, ...patch})
  bumpGsapStudioRegistryRevision()
}

export function listScrollTriggerEntriesForSheet(
  sheetKey: string,
): GsapScrollTriggerRegistryEntry[] {
  const map = getStore().bySheetAddress.get(sheetKey)
  if (!map) return []
  return [...map.values()].sort((a, b) => a.layout.start - b.layout.start)
}

/** Whether this GSAP ScrollTrigger proxy should appear in the page-mode sequencer. */
export function isRegisteredScrollTriggerSheetObject(
  sheetObject: Pick<SheetObject, 'address'>,
): boolean {
  if (!isGsapScrollTriggerSheetObjectKey(sheetObject.address.objectKey)) {
    return false
  }
  const key = sheetAddressKey(sheetObject.address)
  return listScrollTriggerEntriesForSheet(key).some(
    (entry) =>
      entry.sheetObject?.address.objectKey === sheetObject.address.objectKey,
  )
}

export function clearScrollTriggerRegistryForTests(): void {
  getStore().bySheetAddress.clear()
}

export function clearScrollTriggerRegistryForSheetObject(
  sheetObject: SheetObject,
  scrollTriggerId?: string,
): void {
  const sheetKey = sheetAddressKey(sheetObject.address)
  const map = getStore().bySheetAddress.get(sheetKey)
  if (!map) return

  let removed = false
  if (scrollTriggerId !== undefined) {
    const entry = map.get(scrollTriggerId)
    if (entry?.sheetObject === sheetObject && map.delete(scrollTriggerId)) {
      removed = true
    }
  } else {
    for (const [id, entry] of [...map.entries()]) {
      if (entry.sheetObject === sheetObject) {
        map.delete(id)
        removed = true
      }
    }
  }

  if (map.size === 0) {
    getStore().bySheetAddress.delete(sheetKey)
  }
  if (removed) {
    bumpGsapStudioRegistryRevision()
  }
}

export function unregisterScrollTriggerOnSheet(
  address: SheetAddress,
  scrollTriggerId: string,
): void {
  const sheetKey = sheetAddressKey(address)
  const entry = getStore().bySheetAddress.get(sheetKey)?.get(scrollTriggerId)
  if (entry?.sheetObject) {
    clearScrollTriggerRegistryForSheetObject(entry.sheetObject, scrollTriggerId)
  }
}

export function clearScrollTriggerRegistryForSheetAddress(
  address: SheetAddress,
): void {
  const key = sheetAddressKey(address)
  if (getStore().bySheetAddress.delete(key)) {
    bumpGsapStudioRegistryRevision()
  }
}
