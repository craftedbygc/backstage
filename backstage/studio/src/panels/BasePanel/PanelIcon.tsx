import React from 'react'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {usePrism} from '@unseenco/backstage/react'
import {
  Details,
  Gear,
  History,
  Outline,
} from '@unseenco/backstage/studio/uiComponents/icons'
import TimelineIcon from '@unseenco/backstage/studio/uiComponents/icons/TimelineIcon'
import PaneIcon from './PaneIcon'
import {extensionPaneOf, rightPaneTitle} from './mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from './mergedPanesState'
import styles from './PaneTabs.module.css'

const rightPaneIcons = {Details, Versions: History, Settings: Gear}

/** The icon on a pane's tab: Studio's own panes', or its extension's. */
const PanelIcon: React.FC<{panelId: UIPanelId}> = ({panelId}) => {
  const pane = usePrism(() => extensionPaneOf(panelId), [panelId])
  const rightPane = usePrism(rightPaneTitle, [])
  if (pane) return <PaneIcon definition={pane.definition} />

  const Icon =
    panelId === outlinePanelId
      ? Outline
      : panelId === detailPanelId
        ? rightPaneIcons[rightPane]
        : panelId === sequencerPanelId
          ? TimelineIcon
          : undefined
  return (
    <span className={styles.icon} aria-hidden="true">
      {Icon && <Icon />}
    </span>
  )
}

export default PanelIcon
