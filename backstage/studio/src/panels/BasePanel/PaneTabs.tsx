import {Tabs} from '@base-ui/react/tabs'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {usePrism} from '@unseenco/backstage/react'
import React, {useLayoutEffect, useRef} from 'react'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import ChevronDown from '@unseenco/backstage/studio/uiComponents/icons/ChevronDown'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import PanelIcon from './PanelIcon'
import {closePanel, panelTitle} from './mergedPanes'
import styles from './PaneTabs.module.css'
import {splitTabs} from './splitTabs'

export const usePanelTitle = (panelId: UIPanelId) =>
  usePrism(() => panelTitle(panelId), [panelId])

/** A bar with a tab for each pane, and the content of the open one. */
const PaneTabs: React.FC<{
  panels: UIPanelId[]
  shown: UIPanelId
  onShow: (panelId: UIPanelId) => void
  /** The space in the bar for tabs. */
  tabsWidth: number
  /** What the tabs are, for screen readers. */
  label: string
  /** Draws the bar around the tabs. */
  renderBar: (tabs: React.ReactNode) => React.ReactNode
  children: React.ReactNode
}> = ({panels, shown, onShow, tabsWidth, label, renderBar, children}) => {
  const activeTab = useRef<HTMLButtonElement>(null)
  const focusTab = useRef(false)
  useLayoutEffect(() => {
    if (!focusTab.current) return
    focusTab.current = false
    activeTab.current?.focus()
  }, [shown])

  const {shown: inBar, inMenu} = splitTabs(panels, shown, tabsWidth)
  return (
    <Tabs.Root className={styles.root} value={shown} onValueChange={onShow}>
      {renderBar(
        <>
          <Tabs.List className={styles.tabs} aria-label={label}>
            {inBar.map((panelId) => (
              <PaneTab
                key={panelId}
                panelId={panelId}
                ref={panelId === shown ? activeTab : undefined}
                onDelete={() => {
                  focusTab.current = true
                  closePanel(panelId)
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
              {inMenu.map((panelId) => (
                <PaneMenuItem key={panelId} panelId={panelId} onShow={onShow} />
              ))}
            </Menu>
          )}
        </>,
      )}
      <Tabs.Panel
        className={styles.panel}
        value={shown}
        // The content takes focus itself.
        tabIndex={-1}
      >
        {children}
      </Tabs.Panel>
    </Tabs.Root>
  )
}

const PaneTab: React.FC<{
  panelId: UIPanelId
  onDelete: () => void
  ref?: React.Ref<HTMLButtonElement>
}> = ({panelId, onDelete, ref}) => {
  const title = usePanelTitle(panelId)
  return (
    <span className={styles.tab} role="presentation" data-panel-id={panelId}>
      <Tabs.Tab
        ref={ref}
        className={styles.tabButton}
        value={panelId}
        aria-keyshortcuts="Delete"
        onKeyDown={(e) => {
          if (e.key !== 'Delete') return
          e.stopPropagation()
          onDelete()
        }}
      >
        <PanelIcon panelId={panelId} />
        <span title={title}>{title}</span>
      </Tabs.Tab>
      {/* By keyboard, it's the tab's Delete key. */}
      <button
        type="button"
        className={styles.closeTab}
        aria-label={`Close ${title}`}
        tabIndex={-1}
        onClick={() => closePanel(panelId)}
      >
        <Close width={10} height={10} />
      </button>
    </span>
  )
}

const PaneMenuItem: React.FC<{
  panelId: UIPanelId
  onShow: (panelId: UIPanelId) => void
}> = ({panelId, onShow}) => (
  <MenuItem
    icon={<PanelIcon panelId={panelId} />}
    onClick={() => onShow(panelId)}
  >
    {usePanelTitle(panelId)}
  </MenuItem>
)

export default PaneTabs
