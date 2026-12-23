import {Tabs} from '@base-ui/react/tabs'
import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import React, {useLayoutEffect, useRef} from 'react'
import styles from './DockedPanes.module.css'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import ChevronDown from '@unseenco/backstage/studio/uiComponents/icons/ChevronDown'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import DockLayout from '@unseenco/backstage/studio/uiComponents/icons/DockLayout'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import ExtensionPaneContent from './ExtensionPaneContent'
import PaneIcon from './PaneIcon'
import {splitTabs} from './dockedTabs'

/** The bar's padding, and the float button with its gap. */
const barChromeWidth = 10 + 26

const useTitle = ({instanceId, definition}: PaneInstance) =>
  useVal(getStudio().paneManager.titleD(instanceId, definition.class))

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

  const activeTab = useRef<HTMLButtonElement>(null)
  const focusTab = useRef(false)
  useLayoutEffect(() => {
    if (!focusTab.current) return
    focusTab.current = false
    activeTab.current?.focus()
  }, [activeId])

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

  const {shown, inMenu} = splitTabs(panes, active, panesWidth - barChromeWidth)
  return (
    <Tabs.Root
      className={styles.root}
      value={activeId}
      onValueChange={(id) => paneManager.bringToFront(id)}
    >
      <div className={styles.bar}>
        <Tabs.List className={styles.tabs} aria-label="Docked panes">
          {shown.map((pane) => (
            <PaneTab
              key={pane.instanceId}
              pane={pane}
              ref={pane === active ? activeTab : undefined}
              onDelete={() => {
                focusTab.current = true
                pane.pane.close()
              }}
            />
          ))}
        </Tabs.List>
        {inMenu.length > 0 && (
          <Menu
            align="end"
            tooltip="More panes"
            trigger={
              <Button
                variant="ghost"
                className={styles.more}
                aria-label={`${inMenu.length} more panes`}
              >
                +{inMenu.length}
                <ChevronDown />
              </Button>
            }
          >
            {inMenu.map((pane) => (
              <PaneMenuItem key={pane.instanceId} pane={pane} />
            ))}
          </Menu>
        )}
        {floatButton}
      </div>
      <Tabs.Panel
        className={styles.panel}
        value={activeId}
        // The content takes focus itself.
        tabIndex={-1}
      >
        {content}
      </Tabs.Panel>
    </Tabs.Root>
  )
}

const SinglePane: React.FC<{
  pane: PaneInstance
  floatButton: React.ReactNode
  children: React.ReactNode
}> = ({pane, floatButton, children}) => {
  const title = useTitle(pane)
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

const PaneTab: React.FC<{
  pane: PaneInstance
  onDelete: () => void
  ref?: React.Ref<HTMLButtonElement>
}> = ({pane, onDelete, ref}) => {
  const title = useTitle(pane)
  return (
    <span className={styles.tab} role="presentation">
      <Tabs.Tab
        ref={ref}
        className={styles.tabButton}
        value={pane.instanceId}
        aria-keyshortcuts="Delete"
        onKeyDown={(e) => {
          if (e.key !== 'Delete') return
          e.stopPropagation()
          onDelete()
        }}
      >
        <PaneIcon definition={pane.definition} />
        <span title={title}>{title}</span>
      </Tabs.Tab>
      {/* By keyboard, it's the tab's Delete key. */}
      <button
        type="button"
        className={styles.closeTab}
        aria-label={`Close ${title}`}
        tabIndex={-1}
        onClick={pane.pane.close}
      >
        <Close width={10} height={10} />
      </button>
    </span>
  )
}

const PaneMenuItem: React.FC<{pane: PaneInstance}> = ({pane}) => (
  <MenuItem
    icon={<PaneIcon definition={pane.definition} />}
    onClick={() => getStudio().paneManager.bringToFront(pane.instanceId)}
  >
    {useTitle(pane)}
  </MenuItem>
)

export default DockedPanes
