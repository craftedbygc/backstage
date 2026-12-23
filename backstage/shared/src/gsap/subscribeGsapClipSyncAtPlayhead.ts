import type {Pointer} from '@unseenco/backstage/dataverse'
import {pointerToPrism, prism, val} from '@unseenco/backstage/dataverse'
import {gsapStudioRegistryRevisionPointer} from './gsapStudioRegistryRevision'
import {
  prepareGsapClipSyncGroups,
  syncPreparedGsapClipGroupsAtPosition,
} from './prepareGsapClipSync'
import type {GsapClipTimingSource} from './syncGsapClipsAtSequencePosition'

type GsapClipSyncSequenceSource = {
  readonly pointer: {readonly position: Pointer<number>}
  getGsapClipTimings(): ReadonlyArray<GsapClipTimingSource>
}

/**
 * Keeps registered GSAP tweens aligned with the sequence playhead and clip list.
 * Uses `onStale` so scrub clicks apply synchronously (not only on the next tick).
 */
export function subscribeGsapClipSyncAtPlayhead(
  source: GsapClipSyncSequenceSource,
): () => void {
  const positionPointer = source.pointer.position
  const positionPrism = pointerToPrism(positionPointer)

  const clipsPrism = prism(() => {
    val(gsapStudioRegistryRevisionPointer)
    return source.getGsapClipTimings()
  })

  const preparedPrism = prism(() => {
    const clips = clipsPrism.getValue()
    return prepareGsapClipSyncGroups(clips)
  })

  const syncNow = (force: boolean) => {
    const groups = preparedPrism.getValue()
    if (groups.length === 0) return
    syncPreparedGsapClipGroupsAtPosition(val(positionPointer), groups, force)
  }

  const untapPosition = positionPrism.onStale(() => syncNow(false))
  const untapClips = clipsPrism.onStale(() => syncNow(true))

  // Forced: the app may have moved the animations since an earlier subscription.
  syncNow(true)

  return () => {
    untapPosition()
    untapClips()
  }
}
