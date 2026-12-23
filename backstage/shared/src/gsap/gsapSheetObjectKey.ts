import {crossBundleSingleton} from '@unseenco/backstage-shared/utils/crossBundleSingleton'
import type {AnimationLibraryId} from '@unseenco/backstage-shared/animationLibraries/types'

/** Default GSAP outline namespace segment (first path component). */
export const DEFAULT_GSAP_SHEET_OBJECT_NAMESPACE = 'GSAP'

/** Default Anime.js outline namespace segment (first path component). */
export const DEFAULT_ANIMEJS_SHEET_OBJECT_NAMESPACE = 'Anime.js'

const DEFAULT_NAMESPACES: Record<AnimationLibraryId, string> = {
  gsap: DEFAULT_GSAP_SHEET_OBJECT_NAMESPACE,
  animejs: DEFAULT_ANIMEJS_SHEET_OBJECT_NAMESPACE,
}

// Shared with bundles built before several libraries existed, which only know
// `namespace` (the GSAP one). Keep that field, and add the others beside it.
type ConfiguredNamespaceStore = {
  namespace: string
  others?: Partial<Record<AnimationLibraryId, string>>
}

function getNamespaceStore(): ConfiguredNamespaceStore {
  return crossBundleSingleton('gsap_configuredNamespace', () => ({
    namespace: DEFAULT_GSAP_SHEET_OBJECT_NAMESPACE,
  }))
}

export function setConfiguredAnimationNamespace(
  library: AnimationLibraryId,
  namespace: string,
): void {
  const store = getNamespaceStore()
  if (library === 'gsap') {
    store.namespace = namespace.trim()
  } else {
    store.others = {...store.others, [library]: namespace.trim()}
  }
}

export function getConfiguredAnimationNamespace(
  library: AnimationLibraryId,
): string {
  const store = getNamespaceStore()
  return library === 'gsap'
    ? store.namespace
    : (store.others?.[library] ?? DEFAULT_NAMESPACES[library])
}

export function setConfiguredGsapSheetObjectNamespace(namespace: string): void {
  setConfiguredAnimationNamespace('gsap', namespace)
}

export function getConfiguredGsapSheetObjectNamespace(): string {
  return getConfiguredAnimationNamespace('gsap')
}

/** First segment of a Backstage slashed object key (`foo / bar` → `foo`). */
function firstSlashedPathSegment(objectKey: string): string {
  return objectKey.split(/\s*\/\s*/g)[0]?.trim() ?? objectKey.trim()
}

const LIBRARY_IDS: ReadonlyArray<AnimationLibraryId> = ['gsap', 'animejs']

/**
 * Which library's outline proxy namespace a sheet object key belongs to.
 * Keys are sanitised by Backstage as `Namespace / label`, not `Namespace/label`.
 */
export function libraryForSheetObjectKey(
  objectKey: string,
): AnimationLibraryId | undefined {
  const first = firstSlashedPathSegment(objectKey)
  return LIBRARY_IDS.find(
    (library) => getConfiguredAnimationNamespace(library) === first,
  )
}

/** Whether a sheet object key belongs to any animation library's proxy namespace. */
export function isGsapSheetObjectKey(objectKey: string): boolean {
  return libraryForSheetObjectKey(objectKey) !== undefined
}

/** Outline proxy for a registered scroll trigger (`GSAP / ScrollTriggers / …`, `Anime.js / ScrollObservers / …`). */
export function isGsapScrollTriggerSheetObjectKey(objectKey: string): boolean {
  const library = libraryForSheetObjectKey(objectKey)
  if (!library) return false
  const segments = objectKey.split(/\s*\/\s*/g).map((s) => s.trim())
  return segments[1] === SCROLL_SUB_NAMESPACE[library]
}

const SCROLL_SUB_NAMESPACE: Record<AnimationLibraryId, string> = {
  gsap: 'ScrollTriggers',
  animejs: 'ScrollObservers',
}
