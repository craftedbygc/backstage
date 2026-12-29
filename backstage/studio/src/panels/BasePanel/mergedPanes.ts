import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {panelIdOfPane} from '@unseenco/backstage/studio/PaneManager'
import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import {
  versionPlaces,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {resolveSequenceEditorSheet} from '@unseenco/backstage/studio/selectors'
import {settingsPaneOpen} from '@unseenco/backstage/studio/settings/settingsStore'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {studioWindowSize} from '@unseenco/backstage/studio/styles/studioScale'
import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import {panelDimsToPanelPosition} from './BasePanel'
import type {PanelStuff} from './BasePanel'
import {panelPositionToEdges} from './common'
import {
  detailPanelId,
  mergedIdOf,
  mergePanes,
  moveTab,
  outlinePanelId,
  sequencerPanelId,
  shownTab,
  splitOff,
} from './mergedPanesState'
import type {PaneBarEntry} from './paneDrop'
import {drawnPaneHeight} from './paneDrop'
import {bringPaneToFront} from './paneStackAtom'

/** Several open panes in one floating card. */
export type OpenMergedPane = {
  id: UIPanelId
  /** The open ones, in tab order. */
  panels: UIPanelId[]
  shown: UIPanelId
}

/** Room for content under the tabs, whatever pane they were merged into. */
const minMergedHeight = 420

/** How far a pane is moved when it would open right on top of another. */
const splitOffset = 28

const isDocked = () => isDockedMode(val(getStudio().atomP.ahistoric.dockedMode))

/** The extension pane with this panel id, if it's open. */
export const extensionPaneOf = (panelId: UIPanelId): PaneInstance | undefined =>
  Object.values(val(getStudio().paneManager.allPanesD)).find(
    (pane) => panelIdOfPane(pane!.instanceId) === panelId,
  )

/** The open panes that float over the page. Docked, only extensions' can. */
export const floatingPanelsD: Prism<UIPanelId[]> = prism(() => {
  const {atomP, paneManager} = getStudio()
  const {ahistoric} = atomP
  const docked = isDocked()
  const panels: UIPanelId[] = []
  if (!docked) {
    if (!isSinglePane() && val(ahistoric.pinOutline) !== false) {
      panels.push(outlinePanelId)
    }
    if (
      val(ahistoric.pinDetails) !== false &&
      // The single pane can't be merged. What takes its place can.
      (!isSinglePane() || rightPaneTitle() !== 'Details')
    ) {
      panels.push(detailPanelId)
    }
    if (
      !isBackstageLiteStudio() &&
      val(ahistoric.pinSequenceEditor) !== false &&
      // Without a sheet, the sequencer doesn't show.
      resolveSequenceEditorSheet({fallbackToProjectSheet: true})
    ) {
      panels.push(sequencerPanelId)
    }
  }
  const floating = val(ahistoric.floatingPanes) ?? {}
  for (const pane of Object.values(val(paneManager.allPanesD))) {
    const {instanceId} = pane!
    if (!docked || floating[instanceId]) panels.push(panelIdOfPane(instanceId))
  }
  return panels
})

/** The merged panes with at least two tabs open. With one, it's a pane again. */
export const openMergedPanesD: Prism<OpenMergedPane[]> = prism(() => {
  const mergedPanes = val(getStudio().atomP.ahistoric.mergedPanes) ?? {}
  const floating = val(floatingPanelsD)
  return (Object.keys(mergedPanes) as UIPanelId[]).flatMap((id) => {
    const {panels, active} = mergedPanes[id]!
    const isOpen = (panelId: UIPanelId) => floating.includes(panelId)
    const open = panels.filter(isOpen)
    if (open.length < 2) return []
    return [{id, panels: open, shown: shownTab(panels, active, isOpen)!}]
  })
})

/** Is it a tab of a merged pane now? Can be read in a prism. */
export const isPanelMerged = (panelId: UIPanelId): boolean =>
  val(openMergedPanesD).some(({panels}) => panels.includes(panelId))

/** Is it open, and not behind another tab? Can be read in a prism. */
export function isPanelShown(panelId: UIPanelId): boolean {
  const {ahistoric} = getStudio().atomP
  const pinned =
    panelId === outlinePanelId
      ? val(ahistoric.pinOutline)
      : panelId === detailPanelId
        ? val(ahistoric.pinDetails)
        : val(ahistoric.pinSequenceEditor)
  if (pinned === false) return false
  const merged = val(openMergedPanesD).find(({panels}) =>
    panels.includes(panelId),
  )
  return !merged || merged.shown === panelId
}

/** The title on a pane's tab. A merged pane has that of the tab it shows. */
export function panelTitle(panelId: UIPanelId): string {
  if (panelId === outlinePanelId) return 'Outline'
  if (panelId === sequencerPanelId) return 'Sequencer'
  if (panelId === detailPanelId) return rightPaneTitle()
  const merged = val(openMergedPanesD).find(({id}) => id === panelId)
  if (merged) return panelTitle(merged.shown)
  const pane = extensionPaneOf(panelId)
  if (!pane) return ''
  const {paneManager} = getStudio()
  return val(paneManager.titleD(pane.instanceId, pane.definition.class))
}

/** What has the Details pane's place. */
export function rightPaneTitle(): 'Details' | 'Versions' | 'Settings' {
  if (val(settingsPaneOpen.pointer)) return 'Settings'
  return val(versionsPanelOpen.pointer) && versionPlaces().length > 0
    ? 'Versions'
    : 'Details'
}

export function closePanel(panelId: UIPanelId) {
  const pane = extensionPaneOf(panelId)
  if (pane) return pane.pane.close()
  getStudio().transaction(({stateEditors}) => {
    const {ahistoric} = stateEditors.studio
    if (panelId === outlinePanelId) ahistoric.setPinOutline(false)
    else if (panelId === detailPanelId) ahistoric.setPinDetails(false)
    else if (panelId === sequencerPanelId) ahistoric.setPinSequenceEditor(false)
  })
}

export function showMergedTab(id: UIPanelId, panelId: UIPanelId) {
  getStudio().transaction(({drafts}) => {
    drafts.ahistoric.mergedPanes![id]!.active = panelId
  })
}

export function moveMergedTab(
  ...args: [UIPanelId, 'before' | 'after', UIPanelId]
) {
  getStudio().transaction(({drafts}) => moveTab(drafts.ahistoric, ...args))
}

/** An id whose position isn't stored yet, say by one that was split again. */
function newMergedId(): UIPanelId {
  const {atomP} = getStudio()
  const mergedPanes = val(atomP.ahistoric.mergedPanes) ?? {}
  const positions = val(atomP.historic.panelPositions) ?? {}
  for (let i = 1; ; i++) {
    const id = `merged-${i}` as UIPanelId
    if (!mergedPanes[id] && !positions[id]) return id
  }
}

const tabsOf = (panelId: UIPanelId) =>
  val(openMergedPanesD).find(({id}) => id === panelId)

/** Makes `panels` tabs of the floating pane `target`, in its place. */
function mergeInto(
  target: PanelStuff,
  targetHeight: number,
  panels: UIPanelId[],
  active: UIPanelId,
) {
  const {mergedPanes} = getStudio().atomP.ahistoric
  // A merged pane's own id, or the one a pane that's left alone still has.
  const into = tabsOf(target.panelId)
    ? target.panelId
    : (mergedIdOf(val(mergedPanes), target.panelId) ?? newMergedId())
  const {left, top} = target.dims
  const origin = panelDimsToPanelPosition(
    {
      left,
      top,
      width: target.storedWidth,
      height: Math.max(targetHeight, minMergedHeight),
    },
    studioWindowSize(),
    'px',
  )
  getStudio().transaction(({drafts}) => {
    mergePanes(drafts.ahistoric, {
      into,
      target: target.panelId,
      origin,
      panels,
      active,
    })
  })
  bringPaneToFront(into)
}

/** Drops a floating pane, merged or not, on another's title bar. */
export function mergePaneInto(panelId: UIPanelId, target: PaneBarEntry) {
  const merged = tabsOf(panelId)
  const all = val(getStudio().atomP.ahistoric.mergedPanes[panelId])?.panels
  mergeInto(
    target.panel.current,
    drawnPaneHeight(target),
    // Closed tabs go along.
    merged && all ? [...all] : [panelId],
    merged?.shown ?? panelId,
  )
}

/** The floating panes that aren't in `panelId` yet. */
export function panesToCombine(panelId: UIPanelId): UIPanelId[] {
  const own = tabsOf(panelId)?.panels ?? [panelId]
  return val(floatingPanelsD).filter((id) => !own.includes(id))
}

/** Merges every floating pane into this one. */
export function combinePanes(panel: PanelStuff) {
  const {panelId} = panel
  mergeInto(
    panel,
    panel.autoHeight ? 0 : panel.storedDims.height,
    panesToCombine(panelId),
    tabsOf(panelId)?.shown ?? panelId,
  )
}

/** Puts every tab of a merged pane back where it was before. */
export function splitMergedPane(id: UIPanelId) {
  getStudio().transaction(({drafts}) => {
    delete drafts.ahistoric.mergedPanes![id]
  })
}

/** Where a tab's pane floats by itself, before or without being merged. */
export function ownFloatingPlace(
  panelId: UIPanelId,
  defaultPosition: PanelPosition,
) {
  const position =
    val(getStudio().atomP.historic.panelPositions[panelId]) ?? defaultPosition
  const {left, top, right, bottom} = panelPositionToEdges(
    position,
    studioWindowSize(),
  )
  return {
    dims: {left, top, width: right - left, height: bottom - top},
    // As in `BasePanel`: one stored before px positions was content-sized.
    autoHeight:
      panelId !== sequencerPanelId &&
      (position.unit !== 'px' || position.autoHeight === true),
  }
}

/**
 * Takes one tab out of a merged pane. It goes `to` where it was dropped, or
 * else back to where it was, or beside the merged pane's corner if it would
 * cover that.
 */
export function floatMergedTab(
  merged: PanelStuff,
  panelId: UIPanelId,
  defaultPosition: PanelPosition,
  to?: {left: number; top: number},
) {
  const {left, top} = merged.dims
  const {dims, autoHeight} = ownFloatingPlace(panelId, defaultPosition)
  const covers =
    Math.abs(dims.left - left) < splitOffset &&
    Math.abs(dims.top - top) < splitOffset
  const corner =
    to ??
    (covers ? {left: left + splitOffset, top: top + splitOffset} : undefined)
  getStudio().transaction(({drafts, stateEditors}) => {
    splitOff(drafts.ahistoric, panelId)
    if (!corner) return
    stateEditors.studio.historic.panelPositions.setPanelPosition({
      panelId,
      position: panelDimsToPanelPosition(
        {...dims, ...corner},
        studioWindowSize(),
        panelId === sequencerPanelId ? 'fraction' : 'px',
        autoHeight,
      ),
    })
  })
  bringPaneToFront(panelId)
}
