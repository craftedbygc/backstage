import type {PaneInstance} from '@unseenco/backstage/studio/PaneManager'
import React, {useLayoutEffect, useState} from 'react'
import styles from './BasePanel.module.css'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {registerPaneContent} from './mountedPanes'
import {runMount} from '@unseenco/backstage/studio/utils/runMount'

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
 * Mounts a pane's content into a new node inside `container`.
 */
function mountPane(
  container: HTMLElement,
  {definition, pane}: PaneInstance,
  onError: (error: Error) => void,
): () => void {
  const {node, remove} = addMountNode(container, definition.styles === 'page')
  const unmount = runMount(
    (signal) =>
      definition.mount({
        paneId: pane.id,
        node,
        studio: getStudio().publicApi,
        pane,
        signal,
      }),
    (e) => {
      console.error(e)
      onError(toError(e))
    },
  )

  return () => {
    unmount()
    // Whatever the extension left in it goes too, so a hot-reloaded pane
    // never shows its old version next to the new one.
    remove()
  }
}

/** What the extension renders in its pane, or the error it threw. */
const ExtensionPaneContent: React.FC<{
  paneInstance: PaneInstance
  /** As tall as the content, instead of filling the pane. */
  autoHeight?: boolean
}> = ({paneInstance, autoHeight = false}) => {
  const {instanceId, definition, pane} = paneInstance
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [error, setError] = useState<Error | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)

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
    <>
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
        data-auto-height={autoHeight ? '' : undefined}
        hidden={error !== undefined}
        tabIndex={-1}
        ref={setContainer}
      />
    </>
  )
}

export default ExtensionPaneContent
