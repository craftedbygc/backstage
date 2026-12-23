import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import {panelIdOfPane} from '@unseenco/backstage/studio/PaneManager'
import React, {useLayoutEffect, useMemo, useState} from 'react'
import styles from './BasePanel.module.css'
import PaneBar from './PaneBar'
import BasePanel, {usePanel} from './BasePanel'
import PanelWrapper from './PanelWrapper'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {floatingPaneBaseZIndex} from './paneStack'
import {floatingCardStyle} from './common'
import {paneDefaultPosition, paneMinSize} from './extensionPanePosition'
import {registerPaneContent} from './mountedPanes'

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
      <Content paneInstance={paneInstance} />
    </BasePanel>
  )
}

const PaneError: React.FC<{
  error: Error
  onReload: () => void
  onClose: () => void
}> = ({error, onReload, onClose}) => (
  <div className={styles.error} role="alert">
    This pane couldn’t open. The console has the full error.
    <ScrollArea
      orientation="both"
      className={styles.errorScroll}
      viewportClassName={styles.errorPre}
    >
      <pre>{error.stack ?? error.message}</pre>
    </ScrollArea>
    <div className={styles.errorActions}>
      <Button onClick={onReload}>Reload pane</Button>
      <Button variant="ghost" onClick={onClose}>
        Close
      </Button>
    </div>
  </div>
)

let lastSlotId = 0

/**
 * Adds the node a pane is mounted into. With `styles: 'page'` it goes in the
 * page's own DOM, under Studio's host element, and shows in the pane through a
 * slot, so the page's CSS applies to it.
 */
function addMountNode(container: HTMLElement, inPage: boolean) {
  const node = document.createElement('div')
  const root = container.getRootNode()
  const host = inPage && root instanceof ShadowRoot ? root.host : undefined
  if (!host) {
    container.appendChild(node)
    return {node, remove: () => node.remove()}
  }

  const slot = document.createElement('slot')
  slot.name = `backstage-pane-${++lastSlotId}`
  node.slot = slot.name
  container.appendChild(slot)
  host.appendChild(node)
  return {
    node,
    remove: () => {
      node.remove()
      slot.remove()
    },
  }
}

const toError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)))

/**
 * Mounts a pane's content into a new node inside `container`. Its code is the
 * extension's, so nothing it throws may reach React: Studio is one tree, and an
 * uncaught error in an effect unmounts all of it.
 */
function mountPane(
  container: HTMLElement,
  {definition, pane}: PaneInstance,
  onError: (error: Error) => void,
): () => void {
  const {node, remove} = addMountNode(container, definition.styles === 'page')
  const abort = new AbortController()
  const {signal} = abort
  let cleanup: unknown

  const runCleanup = () => {
    try {
      if (typeof cleanup === 'function') cleanup()
    } catch (e) {
      console.error(e)
    }
    cleanup = undefined
  }

  const fail = (e: unknown) => {
    // Unmounting it is what stopped it, say an aborted fetch.
    if (signal.aborted && signal.reason === e) return
    console.error(e)
    if (signal.aborted) return
    abort.abort()
    onError(toError(e))
  }

  try {
    const studio = getStudio().publicApi
    const result = definition.mount({
      paneId: pane.id,
      node,
      studio,
      pane,
      signal,
    })
    if (result instanceof Promise) {
      result.then((asyncCleanup) => {
        cleanup = asyncCleanup
        // It closed before `mount` was done.
        if (signal.aborted) runCleanup()
      }, fail)
    } else {
      cleanup = result
    }
  } catch (e) {
    fail(e)
  }

  return () => {
    abort.abort()
    runCleanup()
    // Whatever the extension left in it goes too, so a hot-reloaded pane
    // never shows its old version next to the new one.
    remove()
  }
}

const Content: React.FC<{paneInstance: PaneInstance}> = ({paneInstance}) => {
  const {instanceId, definition, pane} = paneInstance
  const panel = usePanel()
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [error, setError] = useState<Error | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const title = useVal(
    getStudio().paneManager.titleD(instanceId, definition.class),
  )

  useLayoutEffect(() => {
    if (!container) return
    return registerPaneContent(instanceId, container)
  }, [container, instanceId])

  useLayoutEffect(() => {
    if (!container) return
    setError(undefined)
    return mountPane(container, paneInstance, setError)
    // Not `paneInstance`: a new definition with the same content (a title
    // changed) needn't mount again.
  }, [container, definition.mount, definition.styles, pane, attempt])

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
        <Tooltip content="Close pane">
          <IconButton size="sm" label="Close pane" onClick={pane.close}>
            <Close />
          </IconButton>
        </Tooltip>
      </PaneBar>
      {error && (
        <PaneError
          error={error}
          onReload={() => setAttempt((n) => n + 1)}
          onClose={pane.close}
        />
      )}
      <div
        className={styles.extensionContent}
        data-testid={`backstage-pane-content-${instanceId}`}
        data-auto-height={panel.autoHeight ? '' : undefined}
        hidden={error !== undefined}
        tabIndex={-1}
        ref={setContainer}
      />
    </PanelWrapper>
  )
}

export default ExtensionPaneWrapper
