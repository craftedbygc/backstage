import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import {panelIdOfPane} from '@unseenco/backstage/studio/PaneManager'
import React, {useMemo} from 'react'
import styles from './BasePanel.module.css'
import CombinePanesButton from './CombinePanesButton'
import PaneBar from './PaneBar'
import BasePanel, {usePanel} from './BasePanel'
import PanelWrapper from './PanelWrapper'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import DockPane from '@unseenco/backstage/studio/uiComponents/icons/DockPane'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {floatingPaneBaseZIndex} from './paneStack'
import {floatingCardStyle} from './common'
import {paneDefaultPosition, paneMinSize} from './extensionPanePosition'
import ExtensionPaneContent from './ExtensionPaneContent'

/** An extension's pane, floating over the page. */
const ExtensionPaneWrapper: React.FC<{
  paneInstance: PaneInstance
}> = ({paneInstance}) => {
  const {definition, cascade, instanceId} = paneInstance
  const position = useMemo(
    () => paneDefaultPosition(definition, cascade),
    [definition, cascade],
  )
  return (
    <BasePanel
      panelId={panelIdOfPane(instanceId)}
      defaultPosition={position}
      positionUnit="px"
      minDims={paneMinSize(definition)}
    >
      <FloatingPane paneInstance={paneInstance} />
    </BasePanel>
  )
}

const FloatingPane: React.FC<{paneInstance: PaneInstance}> = ({
  paneInstance,
}) => {
  const {instanceId, definition, pane} = paneInstance
  const {paneManager} = getStudio()
  const panel = usePanel()
  const {isDocked} = useLayoutMode()
  const title = useVal(paneManager.titleD(instanceId, definition.class))

  return (
    <PanelWrapper
      className={styles.extensionPane}
      baseZIndex={floatingPaneBaseZIndex.pluginPanes}
      style={panel.autoHeight ? floatingCardStyle(panel) : undefined}
      role="group"
      aria-label={title}
      data-testid={`backstage-pane-wrapper-${instanceId}`}
    >
      <PaneBar title={title}>
        <CombinePanesButton />
        {isDocked && (
          <Tooltip content="Dock beside Details">
            <IconButton
              size="sm"
              label="Dock beside Details"
              onClick={() => paneManager.setDocked(instanceId, true)}
            >
              <DockPane />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip content="Close pane">
          <IconButton size="sm" label="Close pane" onClick={pane.close}>
            <Close />
          </IconButton>
        </Tooltip>
      </PaneBar>
      <ExtensionPaneContent
        paneInstance={paneInstance}
        autoHeight={panel.autoHeight}
      />
    </PanelWrapper>
  )
}

export default ExtensionPaneWrapper
