import {extractScrollTriggerLayout} from './extractScrollTriggerLayout'
import {defaultPageScrollContext} from '@unseenco/backstage-shared/sheets/pageScrollContext'
import type {PageScrollContext} from '@unseenco/backstage-shared/sheets/pageScrollContext'
import {refreshGsapScrollTriggersFromGlobal} from './scrollTriggerGlobal'
import {
  listScrollTriggerEntriesForSheet,
  updateScrollTriggerLayoutInRegistry,
} from './scrollTriggerRegistry'

/** Re-measures all registered ScrollTriggers on a sheet (after ST refresh / resize). */
export function refreshScrollTriggerLayoutsForSheet(
  sheetKey: string,
  sequenceLength: number,
  pageScrollContext: PageScrollContext = defaultPageScrollContext,
): void {
  refreshGsapScrollTriggersFromGlobal()

  for (const entry of listScrollTriggerEntriesForSheet(sheetKey)) {
    entry.remeasure?.()
    const extracted = extractScrollTriggerLayout(entry.scrollTrigger, {
      sequenceLength,
      id: entry.id,
      label: entry.label,
      pageScrollContext,
      adapter: entry.adapter,
      scrollObserver: entry.scrollObserver,
    })
    if (!extracted.ok) continue
    updateScrollTriggerLayoutInRegistry(sheetKey, entry.id, {
      layout: extracted.value.layout,
      kind: extracted.value.kind,
      animationSpanSeconds: extracted.value.animationSpanSeconds,
      timelineChildren: extracted.value.timelineChildren,
    })
  }
}
