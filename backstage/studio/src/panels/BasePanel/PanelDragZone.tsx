import {
  getStudioRect,
  studioWindowSize,
} from '@unseenco/backstage/studio/styles/studioScale'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import React, {useLayoutEffect, useMemo, useRef} from 'react'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import Grip from '@unseenco/backstage/studio/uiComponents/icons/Grip'
import styles from './BasePanel.module.css'
import {panelDimsToPanelPosition, usePanel} from './BasePanel'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import {
  findDropTarget,
  registerPaneBar,
  setDropTarget,
  takeDropTarget,
} from './paneDrop'
import {mergePaneInto} from './mergedPanes'
import {
  clampFloatingPanePosition,
  floatingPaneBarHeight,
  paneViewportSize,
} from './common'

/** Pressing a control in a title bar doesn't start a drag. */
export function isInteractiveTarget(event: MouseEvent): boolean {
  return event.composedPath().some((node) => {
    if (!(node instanceof HTMLElement)) return false
    if (node.isContentEditable) return true
    if (
      node instanceof HTMLInputElement ||
      node instanceof HTMLButtonElement ||
      node instanceof HTMLSelectElement ||
      node instanceof HTMLTextAreaElement ||
      node instanceof HTMLAnchorElement
    ) {
      return true
    }
    return node.getAttribute('role') === 'button'
  })
}

/**
 * Makes `node` (a floating pane's title bar) move its pane. Pressing a
 * control in it doesn't start a drag. The pane may leave the window, but
 * its bar stays grabbable (see `clampFloatingPanePosition`). Dropped with the
 * pointer on another pane's title bar, it merges with that one.
 *
 * The bar must span the pane's width at its top.
 */
export function usePaneDrag(
  node: HTMLElement | null,
  enabled: boolean = true,
): boolean {
  const panelStuff = usePanel()
  const panelStuffRef = useRef(panelStuff)
  panelStuffRef.current = panelStuff

  const dragOpts: Parameters<typeof useDrag>[1] = useMemo(() => {
    return {
      debugName: 'PanelDragZone',
      disabled: !enabled,
      onDragStart(event) {
        if (isInteractiveTarget(event)) {
          return false
        }
        const stuffBeforeDrag = panelStuffRef.current
        const barRect = node ? getStudioRect(node) : undefined
        const paneWidth = barRect?.width ?? stuffBeforeDrag.dims.width
        const barHeight = barRect?.height ?? floatingPaneBarHeight
        let tempTransaction: CommitOrDiscard | undefined

        const unlock = stuffBeforeDrag.addBoundsHighlightLock()

        return {
          onDrag(dx, dy, event) {
            setDropTarget(findDropTarget(event, stuffBeforeDrag.panelId))
            // The stored size: a height capped to the window comes back
            // when the pane moves up again.
            const newDims: (typeof stuffBeforeDrag)['dims'] = {
              ...stuffBeforeDrag.storedDims,
              width: stuffBeforeDrag.storedWidth,
              ...clampFloatingPanePosition(
                {
                  left: stuffBeforeDrag.dims.left + dx,
                  top: stuffBeforeDrag.dims.top + dy,
                },
                paneWidth,
                paneViewportSize(),
                barHeight,
              ),
            }
            const position = panelDimsToPanelPosition(
              newDims,
              studioWindowSize(),
              stuffBeforeDrag.positionUnit,
              stuffBeforeDrag.autoHeight,
            )

            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.panelPositions.setPanelPosition({
                position,
                panelId: stuffBeforeDrag.positionId,
              })
            })
          },
          onDragEnd(dragHappened, event) {
            unlock()
            const target = takeDropTarget(event)
            if (dragHappened && target) {
              // Its own place is kept, for when it's split off again.
              tempTransaction?.discard()
              mergePaneInto(stuffBeforeDrag.panelId, target)
            } else if (dragHappened) {
              tempTransaction?.commit()
            } else {
              tempTransaction?.discard()
            }
          },
        }
      },
    }
  }, [node, enabled])

  useLayoutEffect(() => {
    if (!node || !enabled) return
    return registerPaneBar({bar: node, panel: panelStuffRef})
  }, [node, enabled])

  const [isDragging] = useDrag(enabled ? node : null, dragOpts)
  usePaneDragActive(isDragging)
  useCssCursorLock(isDragging, 'dragging', 'grabbing')

  // Hovering the bar highlights the pane's bounds.
  useLayoutEffect(() => {
    if (!node || !enabled) return
    let unlock: VoidFn | undefined
    const release = () => {
      const u = unlock
      unlock = undefined
      u?.()
    }
    const onEnter = () => {
      release()
      unlock = panelStuffRef.current.addBoundsHighlightLock()
    }
    node.addEventListener('mouseenter', onEnter)
    node.addEventListener('mouseleave', release)
    return () => {
      node.removeEventListener('mouseenter', onEnter)
      node.removeEventListener('mouseleave', release)
      release()
    }
  }, [node, enabled])

  return isDragging
}

/** The grip at the start of a floating pane's title bar (`.fp-bar .grip`). */
export const PaneGrip: React.FC = () => (
  <span className={styles.grip} aria-hidden="true">
    <Grip />
  </span>
)

/** Class for a pane title bar that drags its pane (grab cursor, grip hover). */
export const dragZoneClassName = styles.dragZone

const PanelDragZone: React.FC<
  React.DetailedHTMLProps<React.HTMLAttributes<HTMLDivElement>, HTMLDivElement>
> = (props) => {
  const [ref, node] = useRefAndState<HTMLDivElement>(null as $IntentionalAny)
  const isDragging = usePaneDrag(node)

  return (
    <div
      {...props}
      className={cx(styles.dragZone, props.className)}
      data-dragging={isDragging || undefined}
      ref={ref}
    />
  )
}

export default PanelDragZone
