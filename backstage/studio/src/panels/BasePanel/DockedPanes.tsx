import {panelIdOfPane} from '@unseenco/backstage/studio/PaneManager'
import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import React from 'react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import DockLayout from '@unseenco/backstage/studio/uiComponents/icons/DockLayout'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import ExtensionPaneContent from './ExtensionPaneContent'
import PaneIcon from './PaneIcon'
import PaneTabs, {usePanelTitle} from './PaneTabs'
import styles from './PaneTabs.module.css'

/** The bar's padding, and the float button with its gap. */
const barChromeWidth = 10 + 26

/**
 * The side column of docked mode: one extension pane with its title, or several
 * as tabs. Only the open tab is mounted.
 */
const DockedPanes: React.FC<{panes: PaneInstance[]}> = ({panes}) => {
  const {paneManager} = getStudio()
  const {panesWidth} = useLayoutMode()
  const activePane = useVal(paneManager.activeDockedPaneD)
  // They're read apart, so one can be a tick behind the other.
  const active = panes.find((pane) => pane === activePane) ?? panes[0]
  const activeId = active.instanceId

  const floatButton = (
    <Tooltip content="Float this pane">
      <IconButton
        className={styles.action}
        label="Float this pane"
        onClick={() => paneManager.setDocked(activeId, false)}
      >
        <DockLayout docked width={14} height={14} />
      </IconButton>
    </Tooltip>
  )
  const content = <ExtensionPaneContent key={activeId} paneInstance={active} />

  if (panes.length === 1) {
    return (
      <SinglePane pane={active} floatButton={floatButton}>
        {content}
      </SinglePane>
    )
  }

  return (
    <PaneTabs
      panels={panes.map((pane) => panelIdOfPane(pane.instanceId))}
      shown={panelIdOfPane(activeId)}
      onShow={(panelId) => {
        const pane = panes.find((p) => panelIdOfPane(p.instanceId) === panelId)
        if (pane) paneManager.bringToFront(pane.instanceId)
      }}
      tabsWidth={panesWidth - barChromeWidth}
      label="Docked panes"
      renderBar={(tabs) => (
        <div className={styles.bar}>
          {tabs}
          {floatButton}
        </div>
      )}
    >
      {content}
    </PaneTabs>
  )
}

const SinglePane: React.FC<{
  pane: PaneInstance
  floatButton: React.ReactNode
  children: React.ReactNode
}> = ({pane, floatButton, children}) => {
  const title = usePanelTitle(panelIdOfPane(pane.instanceId))
  return (
    <div className={styles.root} role="group" aria-label={title}>
      <div className={styles.bar}>
        <span className={styles.title}>
          <PaneIcon definition={pane.definition} />
          <b title={title}>{title}</b>
        </span>
        {floatButton}
        <Tooltip content="Close pane">
          <IconButton
            className={styles.action}
            label="Close pane"
            onClick={pane.pane.close}
          >
            <Close />
          </IconButton>
        </Tooltip>
      </div>
      {children}
    </div>
  )
}

export default DockedPanes
