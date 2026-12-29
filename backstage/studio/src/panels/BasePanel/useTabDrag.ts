import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {Atom} from '@unseenco/backstage/dataverse'
import {useLayoutEffect, useMemo, useRef} from 'react'
import {
  getStudioRect,
  toStudioPx,
} from '@unseenco/backstage/studio/styles/studioScale'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import {usePanel} from './BasePanel'
import {
  clampFloatingPanePosition,
  floatingPaneBarHeight,
  floatingPaneGutter,
  paneViewportSize,
} from './common'
import {
  floatMergedTab,
  mergePaneInto,
  moveMergedTab,
  ownFloatingPlace,
  showMergedTab,
} from './mergedPanes'
import {findDropTarget, setDropTarget, takeDropTarget} from './paneDrop'
import {panelLayout} from './panelLayout'
import {tabSlot} from './tabSlot'

type TabGhost = {
  panelId: UIPanelId
  dims: {left: number; top: number; width: number; height: number}
}

/** Where the tab being dragged out would float if it's dropped now. */
export const tabGhostA = new Atom<{ghost: TabGhost | undefined}>({
  ghost: undefined,
})

/** How far from the bar a tab comes loose. */
const tearDistance = 14

/** The width of a floating pane's grip, before its title. */
const gripWidth = 24

const tabsIn = (node: HTMLElement): HTMLElement[] =>
  Array.from(node.querySelectorAll<HTMLElement>('[data-panel-id]'))

/**
 * Makes the tabs in `node` draggable: along the bar to put them in another
 * order, and off it to float their pane or merge it with another.
 */
export default function useTabDrag(
  node: HTMLElement | null,
  id: UIPanelId,
  panels: UIPanelId[],
) {
  const panel = usePanel()
  const panelRef = useRef(panel)
  panelRef.current = panel
  /** Draws the dragged tab at the pointer, from the place it has now. */
  const placeTab = useRef<(() => void) | undefined>(undefined)

  const opts = useMemo((): Parameters<typeof useDrag>[1] => {
    return {
      debugName: 'useTabDrag',
      // A press still focuses and opens the tab.
      dontBlockMouseDown: true,
      onDragStart(event) {
        const pressed = event.composedPath()
        const tab =
          node &&
          tabsIn(node).find((el) =>
            pressed.includes(el.querySelector('[role="tab"]')!),
          )
        if (!tab) return false
        const panelId = tab.dataset.panelId as UIPanelId
        const bar = tab.closest<HTMLElement>('[data-pane-bar]')!
        const list = tab.parentElement!
        const grabbedAt = toStudioPx(event.clientX) - getStudioRect(tab).left
        const {minDims, defaultPosition} = panelLayout(panelId)
        const own = ownFloatingPlace(panelId, defaultPosition).dims
        const width = Math.max(own.width, minDims.width)
        const height = Math.max(own.height, minDims.height)
        let isShown = false
        let ghost: TabGhost | undefined

        const setGhost = (next: TabGhost | undefined) => {
          if (ghost === next) return
          ghost = next
          tabGhostA.set({ghost})
        }

        return {
          onDrag(_dx, _dy, event) {
            if (!isShown) {
              isShown = true
              showMergedTab(id, panelId)
            }
            const x = toStudioPx(event.clientX)
            const y = toStudioPx(event.clientY)
            const barRect = getStudioRect(bar)
            const isOut =
              x < barRect.left - tearDistance ||
              x > barRect.right + tearDistance ||
              y < barRect.top - tearDistance ||
              y > barRect.bottom + tearDistance
            tab.dataset.dragging = isOut ? 'out' : ''

            if (isOut) {
              placeTab.current = undefined
              tab.style.transform = ''
              const target = findDropTarget(event, panelId)
              setDropTarget(target)
              // The hint on that pane's bar says it all.
              if (target) return setGhost(undefined)
              const viewport = paneViewportSize()
              const corner = clampFloatingPanePosition(
                {
                  left: x - grabbedAt - gripWidth,
                  top: y - floatingPaneBarHeight / 2,
                },
                width,
                viewport,
              )
              setGhost({
                panelId,
                dims: {
                  ...corner,
                  width,
                  height: Math.max(
                    Math.min(
                      height,
                      viewport.height - corner.top - floatingPaneGutter,
                    ),
                    floatingPaneBarHeight,
                  ),
                },
              })
              return
            }

            setDropTarget(undefined)
            setGhost(undefined)
            const left = x - grabbedAt - getStudioRect(list).left
            const tabs = tabsIn(list)
            const slot = tabSlot(
              tabs.map((el) => ({
                left: el.offsetLeft - list.offsetLeft,
                width: el.offsetWidth,
              })),
              tabs.indexOf(tab),
              left,
            )
            if (slot) {
              const other = tabs[slot.index].dataset.panelId as UIPanelId
              moveMergedTab(panelId, slot.side, other)
            }
            placeTab.current = () => {
              const max = list.clientWidth - tab.offsetWidth
              const shift =
                Math.max(Math.min(left, max), 0) -
                (tab.offsetLeft - list.offsetLeft)
              tab.style.transform = `translateX(${shift}px)`
            }
            placeTab.current()
          },
          onDragEnd(_dragHappened, event) {
            placeTab.current = undefined
            tab.style.transform = ''
            delete tab.dataset.dragging
            const droppedAt = ghost?.dims
            const target = takeDropTarget(event)
            setGhost(undefined)
            // A cancelled drag leaves the tab in the pane.
            if (event?.type !== 'pointerup') return
            if (target) mergePaneInto(panelId, target)
            else if (droppedAt) {
              const {left, top} = droppedAt
              floatMergedTab(panelRef.current, panelId, defaultPosition, {
                left,
                top,
              })
            }
          },
        }
      },
    }
  }, [node, id])

  useLayoutEffect(() => placeTab.current?.(), [panels])

  const [isDragging] = useDrag(node, opts)
  usePaneDragActive(isDragging)
  useCssCursorLock(isDragging, 'dragging', 'grabbing')
}
