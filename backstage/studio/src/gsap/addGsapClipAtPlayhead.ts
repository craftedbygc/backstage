import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {val} from '@unseenco/backstage/dataverse'
import {getGsapObjectBinding} from '@unseenco/backstage-shared/gsap/gsapObjectBinding'
import {getAnimationEntryForSheetObject} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {adapterForEntry} from '@unseenco/backstage-shared/animationLibraries/resolveAdapter'
import {introspectTimelineChildren} from '@unseenco/backstage-shared/animationLibraries/timelineChildren'
import {gsapClipIsOnSequence} from '@unseenco/backstage-shared/gsap/gsapClipOnSequence'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

/** Creates a {@link GsapClipTrack} at the current sequence playhead. */
export function addGsapClipAtPlayhead(sheetObject: SheetObject): boolean {
  const binding = getGsapObjectBinding(sheetObject)
  const entry = getAnimationEntryForSheetObject(sheetObject)
  const gsapAnimationId = binding?.gsapAnimationId ?? entry?.id
  if (!gsapAnimationId) return false

  const variant = getStudioActiveSequenceVariant(sheetObject.sheet.address)
  const sheetState = val(
    sheetObject.template.project.pointers.historic.sheetsById[
      sheetObject.address.sheetId
    ],
  )
  if (gsapClipIsOnSequence(sheetObject, variant, sheetState)) {
    return false
  }

  const adapter = adapterForEntry(entry)
  const duration =
    binding?.defaultDuration ??
    entry?.defaultDuration ??
    (entry?.animation ? adapter.readDuration(entry.animation) : 1)

  const timelineChildren =
    entry?.animation != null
      ? introspectTimelineChildren(adapter, entry.animation)
      : []
  const timelineSpan =
    entry?.animation != null ? adapter.readDuration(entry.animation) : duration

  getStudio().transaction(({stateEditors}) => {
    const position = val(sheetObject.sheet.publicApi.sequence.pointer.position)
    stateEditors.coreByProject.historic.sheetsById.sequence.addGsapClipTrack({
      ...sheetObject.address,
      gsapAnimationId,
      ...(adapter.library === 'animejs' ? {library: 'animejs' as const} : {}),
      start: position,
      duration,
      sequenceVariant: variant,
      ...(entry?.animation && adapter.isInfinite(entry.animation)
        ? {cycleDuration: duration}
        : {}),
      ...(timelineChildren.length > 0 ? {timelineChildren, timelineSpan} : {}),
    })
  })
  return true
}
