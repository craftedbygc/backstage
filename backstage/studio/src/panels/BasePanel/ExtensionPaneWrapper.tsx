import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import type {
  PaneClassDefinition,
  PaneInstance,
} from '@unseenco/backstage/studio/BackstageStudio'
import React, {useCallback, useLayoutEffect, useMemo, useState} from 'react'
import styles from './BasePanel.module.css'
import PaneBar from './PaneBar'
import BasePanel from './BasePanel'
import PanelWrapper from './PanelWrapper'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {floatingPaneBaseZIndex} from './paneStack'
import {floatingPaneGutter} from './common'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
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

/** A pane with a `defaultSize` opens beside the floating outline. */
function besideOutline(size: {width: number; height: number}): PanelPosition {
  const left = studioTokenDefaults.outlineWidth + floatingPaneGutter * 2
  const top = studioTokenDefaults.toolbarHeight + floatingPaneGutter * 2
  return {
    unit: 'px',
    edges: {
      left: {from: 'screenLeft', distance: left},
      right: {from: 'screenLeft', distance: left + size.width},
      top: {from: 'screenTop', distance: top},
      bottom: {from: 'screenTop', distance: top + size.height},
    },
  }
}

const ExtensionPaneWrapper: React.FC<{
  paneInstance: PaneInstance<$FixMe>
}> = ({paneInstance}) => {
  const {defaultSize} = paneInstance.definition
  const position = useMemo(
    () => (defaultSize ? besideOutline(defaultSize) : defaultPosition),
    [defaultSize],
  )
  return (
    <BasePanel
      panelId={`pane-${paneInstance.instanceId}` as UIPanelId}
      defaultPosition={position}
      positionUnit={defaultSize ? 'px' : 'fraction'}
      minDims={minDims}
    >
      <Content paneInstance={paneInstance} />
    </BasePanel>
  )
}

const PaneError: React.FC<{error: Error; onReload: () => void}> = ({
  error,
  onReload,
}) => (
  <div className={styles.error} role="alert">
    This pane couldn’t open. The console has the full error.
    <ScrollArea
      orientation="both"
      className={styles.errorScroll}
      viewportClassName={styles.errorPre}
    >
      <pre>{error.stack ?? error.message}</pre>
    </ScrollArea>
    <Button onClick={onReload}>Reload pane</Button>
  </div>
)

/**
 * Mounts a pane's content into a new node inside `container`. Its code is the
 * extension's, so nothing it throws may reach React: Studio is one tree, and an
 * uncaught error in an effect unmounts all of it.
 */
function mountPane(
  container: HTMLElement,
  paneId: string,
  mount: PaneClassDefinition['mount'],
): {unmount: () => void; error?: Error} {
  const node = document.createElement('div')
  node.className = styles.extensionMount
  container.appendChild(node)

  let cleanup: unknown
  let error: Error | undefined
  try {
    cleanup = mount({paneId, node})
  } catch (e) {
    console.error(e)
    error = e instanceof Error ? e : new Error(String(e))
  }

  return {
    error,
    unmount: () => {
      try {
        if (typeof cleanup === 'function') cleanup()
      } catch (e) {
        console.error(e)
      }
      // Whatever the extension left in it goes too, so a hot-reloaded pane
      // never shows its old version next to the new one.
      node.remove()
    },
  }
}

const Content: React.FC<{paneInstance: PaneInstance<$FixMe>}> = ({
  paneInstance,
}) => {
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [error, setError] = useState<Error | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)

  const mount = paneInstance.definition.mount

  useLayoutEffect(() => {
    if (!container) return
    const mounted = mountPane(container, paneInstance.instanceId, mount)
    setError(mounted.error)
    return mounted.unmount
  }, [container, mount, paneInstance.instanceId, attempt])

  const closePane = useCallback(() => {
    getStudio().paneManager.destroyPane(
      paneInstance.instanceId as PaneInstanceId,
    )
  }, [paneInstance])

  return (
    <PanelWrapper
      className={styles.extensionPane}
      baseZIndex={floatingPaneBaseZIndex.pluginPanes}
      data-testid={`backstage-pane-wrapper-${paneInstance.instanceId}`}
    >
      {/* Only a second pane of the same class needs its number. */}
      <PaneBar title={paneInstance.instanceId.replace(/ #1$/, '')}>
        <Tooltip content="Close pane">
          <IconButton size="sm" label="Close pane" onClick={closePane}>
            <Close />
          </IconButton>
        </Tooltip>
      </PaneBar>
      {error && (
        <PaneError error={error} onReload={() => setAttempt((n) => n + 1)} />
      )}
      <div
        className={styles.extensionContent}
        data-testid={`backstage-pane-content-${paneInstance.instanceId}`}
        hidden={error !== undefined}
        ref={setContainer}
      />
    </PanelWrapper>
  )
}

export default ExtensionPaneWrapper
