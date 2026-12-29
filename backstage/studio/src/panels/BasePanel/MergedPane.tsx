import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {Activity, useMemo, useState} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {
  DockLayout,
  DockPane,
  Ellipsis,
} from '@unseenco/backstage/studio/uiComponents/icons'
import {
  PaneSlotProvider,
  useLayoutMode,
} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import RightPanes from '@unseenco/backstage/studio/UIRoot/RightPanes'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import BasePanel, {usePanel} from './BasePanel'
import CombinePanesButton from './CombinePanesButton'
import {floatingPaneBarHeight} from './common'
import ExtensionPaneContent from './ExtensionPaneContent'
import type {OpenMergedPane} from './mergedPanes'
import {
  extensionPaneOf,
  floatMergedTab,
  panesToCombine,
  showMergedTab,
  splitMergedPane,
} from './mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from './mergedPanesState'
import PanelDragZone, {PaneGrip} from './PanelDragZone'
import PanelWrapper from './PanelWrapper'
import {floatingPaneBaseZIndex} from './paneStack'
import PaneTabs from './PaneTabs'
import tabStyles from './PaneTabs.module.css'
import {panelLayout} from './panelLayout'
import useTabDrag from './useTabDrag'

/** The grip, the menu button, and the bar's padding and gaps. */
const barChromeWidth = 20 + 26 + 10
const combineButtonWidth = 26

/** Two tabs and the menu of the others fit. */
const minMergedWidth = 300

/** Several floating panes in one card, as tabs. */
const MergedPane: React.FC<OpenMergedPane> = (merged) => {
  const {id, shown} = merged
  const origin = useVal(getStudio().atomP.ahistoric.mergedPanes[id].origin)
  const {width, height} = usePrism(() => panelLayout(shown).minDims, [shown])
  const minDims = useMemo(
    () => ({
      width: Math.max(width, minMergedWidth),
      height: height + floatingPaneBarHeight,
    }),
    [width, height],
  )
  // It was split a tick ago.
  if (!origin) return null

  return (
    <BasePanel
      panelId={id}
      defaultPosition={origin}
      positionUnit="px"
      minDims={minDims}
    >
      <Card {...merged} />
    </BasePanel>
  )
}

const Card: React.FC<OpenMergedPane> = ({id, panels, shown}) => {
  const {dims} = usePanel()
  const canCombine = usePrism(() => panesToCombine(id).length > 0, [id])
  const contentDims = useMemo(
    () => ({
      left: dims.left,
      top: dims.top + floatingPaneBarHeight,
      width: dims.width,
      height: dims.height - floatingPaneBarHeight,
    }),
    [dims],
  )

  return (
    <PanelWrapper
      baseZIndex={floatingPaneBaseZIndex.outlinePanel}
      role="group"
      aria-label="Merged panes"
      data-testid="MergedPane"
    >
      <PaneTabs
        panels={panels}
        shown={shown}
        onShow={(panelId) => showMergedTab(id, panelId)}
        tabsWidth={
          dims.width - barChromeWidth - (canCombine ? combineButtonWidth : 0)
        }
        label="Merged panes"
        renderBar={(tabs) => (
          <PanelDragZone className={tabStyles.bar} data-pane-bar="">
            <PaneGrip />
            <DraggableTabs id={id} panels={panels}>
              {tabs}
            </DraggableTabs>
            <CombinePanesButton />
            <PaneMenu id={id} shown={shown} />
          </PanelDragZone>
        )}
      >
        <PaneSlotProvider dims={contentDims}>
          {panels.map((panelId) => (
            <Content
              key={panelId}
              panelId={panelId}
              isShown={panelId === shown}
            />
          ))}
        </PaneSlotProvider>
      </PaneTabs>
    </PanelWrapper>
  )
}

const DraggableTabs: React.FC<{
  id: UIPanelId
  panels: UIPanelId[]
  children: React.ReactNode
}> = ({id, panels, children}) => {
  const [node, setNode] = useState<HTMLElement | null>(null)
  useTabDrag(node, id, panels)
  return (
    <div className={tabStyles.draggableTabs} ref={setNode}>
      {children}
    </div>
  )
}

/**
 * Once shown, Outline and Details stay mounted behind another tab, so they keep
 * their scroll and what's folded. The others are mounted only while they show.
 */
const Content: React.FC<{panelId: UIPanelId; isShown: boolean}> = ({
  panelId,
  isShown,
}) => {
  const pane = usePrism(() => extensionPaneOf(panelId), [panelId])
  const [wasShown, setWasShown] = useState(isShown)
  if (isShown && !wasShown) setWasShown(true)
  if (!wasShown) return null

  if (panelId === outlinePanelId || panelId === detailPanelId) {
    return (
      <Activity mode={isShown ? 'visible' : 'hidden'}>
        {panelId === outlinePanelId ? <OutlinePanel /> : <RightPanes />}
      </Activity>
    )
  }
  if (!isShown) return null
  if (pane) return <ExtensionPaneContent paneInstance={pane} />
  return !isBackstageLiteStudio() && panelId === sequencerPanelId ? (
    <SequenceEditorPanel />
  ) : null
}

const PaneMenu: React.FC<{id: UIPanelId; shown: UIPanelId}> = ({id, shown}) => {
  const panel = usePanel()
  const {isDocked} = useLayoutMode()
  const pane = usePrism(() => extensionPaneOf(shown), [shown])

  return (
    <Menu
      align="end"
      tooltip="Pane options"
      trigger={
        <IconButton className={tabStyles.action} label="Pane options">
          <Ellipsis />
        </IconButton>
      }
    >
      <MenuItem
        icon={<DockLayout docked width={14} height={14} />}
        onClick={() =>
          floatMergedTab(panel, shown, panelLayout(shown).defaultPosition)
        }
      >
        Float this pane
      </MenuItem>
      {isDocked && pane && (
        <MenuItem
          icon={<DockPane />}
          onClick={() =>
            getStudio().paneManager.setDocked(pane.instanceId, true)
          }
        >
          Dock beside Details
        </MenuItem>
      )}
      <MenuItem onClick={() => splitMergedPane(id)}>Split all panes</MenuItem>
    </Menu>
  )
}

export default MergedPane
