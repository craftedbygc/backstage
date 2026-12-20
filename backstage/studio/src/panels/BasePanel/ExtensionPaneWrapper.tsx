import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import type {PaneInstance} from '@unseenco/backstage/studio/BackstageStudio'
import React, {useCallback, useLayoutEffect, useState} from 'react'
import styles from './BasePanel.module.css'
import PaneBar from './PaneBar'
import BasePanel from './BasePanel'
import PanelWrapper from './PanelWrapper'
import {ErrorBoundary} from 'react-error-boundary'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {panelZIndexes} from '@unseenco/backstage/studio/panels/BasePanel/common'
import type {
  PaneInstanceId,
  UIPanelId,
} from '@unseenco/backstage-shared/utils/ids'

const defaultPosition: PanelPosition = {
  edges: {
    left: {from: 'screenLeft', distance: 0.3},
    right: {from: 'screenRight', distance: 0.3},
    top: {from: 'screenTop', distance: 0.3},
    bottom: {from: 'screenBottom', distance: 0.3},
  },
}

const minDims = {width: 300, height: 300}

const ExtensionPaneWrapper: React.FC<{
  paneInstance: PaneInstance<$FixMe>
}> = ({paneInstance}) => {
  return (
    <BasePanel
      panelId={`pane-${paneInstance.instanceId}` as UIPanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
    >
      <Content paneInstance={paneInstance} />
    </BasePanel>
  )
}

const ErrorFallback: React.FC<{error: Error}> = (props) => {
  return (
    <div className={styles.error}>
      An error occurred rendering this pane. Open the console for more info.
      <pre>
        {JSON.stringify(
          {message: props.error.message, stack: props.error.stack},
          null,
          2,
        )}
      </pre>
    </div>
  )
}

const Content: React.FC<{paneInstance: PaneInstance<$FixMe>}> = ({
  paneInstance,
}) => {
  const [mountingPoint, setMountingPoint] = useState<HTMLElement | null>(null)

  const mount = paneInstance.definition.mount

  useLayoutEffect(() => {
    if (!mountingPoint) return
    const unmount = mount({
      paneId: paneInstance.instanceId,
      node: mountingPoint!,
    })
    if (typeof unmount === 'function') {
      return unmount
    }
  }, [mountingPoint, mount, paneInstance.instanceId])

  const closePane = useCallback(() => {
    getStudio().paneManager.destroyPane(
      paneInstance.instanceId as PaneInstanceId,
    )
  }, [paneInstance])

  return (
    <PanelWrapper
      className={styles.extensionPane}
      style={{zIndex: panelZIndexes.pluginPanes}}
      data-testid={`backstage-pane-wrapper-${paneInstance.instanceId}`}
    >
      <PaneBar title={paneInstance.instanceId}>
        <Tooltip content="Close pane">
          <IconButton size="sm" label="Close pane" onClick={closePane}>
            <Close />
          </IconButton>
        </Tooltip>
      </PaneBar>
      <ErrorBoundary FallbackComponent={ErrorFallback}>
        <div
          className={styles.extensionContent}
          data-testid={`backstage-pane-content-${paneInstance.instanceId}`}
          ref={setMountingPoint}
        />
      </ErrorBoundary>
    </PanelWrapper>
  )
}

export default ExtensionPaneWrapper
