import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {
  PanelPosition,
  StudioAhistoricState,
} from '@unseenco/backstage/studio/store/types'

export const outlinePanelId = 'outlinePanel' as UIPanelId
/** Details, and what takes its place: Versions and Settings. */
export const detailPanelId = 'detailPanel' as UIPanelId
export const sequencerPanelId = 'sequenceEditor' as UIPanelId

type Ahistoric = Pick<StudioAhistoricState, 'mergedPanes'>

/** The id of the merged pane that has `panelId` as a tab, open or not. */
export const mergedIdOf = (
  mergedPanes: StudioAhistoricState['mergedPanes'],
  panelId: UIPanelId,
): UIPanelId | undefined =>
  (Object.keys(mergedPanes ?? {}) as UIPanelId[]).find((id) =>
    mergedPanes![id]!.panels.includes(panelId),
  )

/** The tab to show: `active`, or the open one next to it when that's closed. */
export function shownTab(
  panels: UIPanelId[],
  active: UIPanelId | undefined,
  isOpen: (id: UIPanelId) => boolean,
): UIPanelId | undefined {
  const index = active ? Math.max(panels.indexOf(active), 0) : 0
  return (
    panels.slice(index).find(isOpen) ??
    panels.slice(0, index).reverse().find(isOpen)
  )
}

/** Brings a pane's tab to the front, if it has been merged. */
export function showTab({mergedPanes}: Ahistoric, panelId: UIPanelId) {
  const id = mergedIdOf(mergedPanes, panelId)
  if (id) mergedPanes![id]!.active = panelId
}

/** Takes a pane out of the merged one it's in. */
export function splitOff({mergedPanes}: Ahistoric, panelId: UIPanelId) {
  const id = mergedIdOf(mergedPanes, panelId)
  if (!id) return
  const merged = mergedPanes![id]!
  const index = merged.panels.indexOf(panelId)
  merged.panels.splice(index, 1)
  if (merged.panels.length === 0) delete mergedPanes![id]
  else if (merged.active === panelId) {
    merged.active = merged.panels[index] ?? merged.panels[index - 1]
  }
}

/** Puts a tab right before or after another one of the same merged pane. */
export function moveTab(
  {mergedPanes}: Ahistoric,
  panelId: UIPanelId,
  side: 'before' | 'after',
  otherId: UIPanelId,
) {
  const id = mergedIdOf(mergedPanes, panelId)
  if (!id || panelId === otherId) return
  const {panels} = mergedPanes![id]!
  if (!panels.includes(otherId)) return
  panels.splice(panels.indexOf(panelId), 1)
  const index = panels.indexOf(otherId)
  panels.splice(side === 'before' ? index : index + 1, 0, panelId)
}

/**
 * Adds panes to the merged pane `into`, which is new when there's none by that
 * id: then `target` is its first tab, and `origin` its place.
 */
export function mergePanes(
  ahistoric: Ahistoric,
  p: {
    into: UIPanelId
    target: UIPanelId
    origin: PanelPosition
    panels: UIPanelId[]
    active: UIPanelId
  },
) {
  const mergedPanes = (ahistoric.mergedPanes ??= {})
  if (!mergedPanes[p.into]) {
    splitOff(ahistoric, p.target)
    mergedPanes[p.into] = {panels: [p.target], origin: p.origin}
  }
  for (const panelId of p.panels) {
    if (mergedPanes[p.into]!.panels.includes(panelId)) continue
    splitOff(ahistoric, panelId)
    mergedPanes[p.into]!.panels.push(panelId)
  }
  mergedPanes[p.into]!.active = p.active
}
