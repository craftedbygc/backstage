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
import {clamp} from 'lodash-es'
import {floatingPaneMinTop, paneViewportSize} from './common'

function isInteractiveTarget(event: MouseEvent): boolean {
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
 * control in it doesn't start a drag. The pane stays inside the window (the
 * whole card when it fits, else at least its bar), so it can always be
 * grabbed again.
 *
 * The bar must span the pane's width at its top, and its offset parent must
 * be the pane's card.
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
        const barRect = node?.getBoundingClientRect()
        const paneWidth = barRect?.width ?? stuffBeforeDrag.dims.width
        // The whole card stays on screen if it fits, else at least its bar.
        const paneRect = (
          node?.offsetParent as HTMLElement | null
        )?.getBoundingClientRect()
        const keepVisibleHeight = Math.min(
          paneRect?.height ?? barRect?.height ?? 34,
          paneViewportSize().height,
        )
        let tempTransaction: CommitOrDiscard | undefined

        const unlock = stuffBeforeDrag.addBoundsHighlightLock()

        return {
          onDrag(dx, dy) {
            const viewport = paneViewportSize()
            const newDims: typeof stuffBeforeDrag['dims'] = {
              ...stuffBeforeDrag.dims,
              top: clamp(
                stuffBeforeDrag.dims.top + dy,
                floatingPaneMinTop,
                Math.max(
                  floatingPaneMinTop,
                  viewport.height - keepVisibleHeight,
                ),
              ),
              left: clamp(
                stuffBeforeDrag.dims.left + dx,
                0,
                Math.max(0, viewport.width - paneWidth),
              ),
            }
            const position = panelDimsToPanelPosition(newDims, {
              width: window.innerWidth,
              height: window.innerHeight,
            })

            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.panelPositions.setPanelPosition({
                position,
                panelId: stuffBeforeDrag.panelId,
              })
            })
          },
          onDragEnd(dragHappened) {
            unlock()
            if (dragHappened) {
              tempTransaction?.commit()
            } else {
              tempTransaction?.discard()
            }
          },
        }
      },
    }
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
