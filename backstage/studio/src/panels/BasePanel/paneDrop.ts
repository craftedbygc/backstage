import {Atom} from '@unseenco/backstage/dataverse'
import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'
import type {PanelStuff} from './BasePanel'

/** A floating pane's title bar on screen. */
export type PaneBarEntry = {
  bar: HTMLElement
  panel: {readonly current: PanelStuff}
}

const bars = new Set<PaneBarEntry>()

/** The title bar the dragged pane merges with if it's dropped now. */
export const dropTargetA = new Atom<{target: PaneBarEntry | undefined}>({
  target: undefined,
})

/** @returns A function that forgets it. */
export function registerPaneBar(entry: PaneBarEntry) {
  bars.add(entry)
  return () => {
    bars.delete(entry)
    if (dropTargetA.get().target === entry) setDropTarget(undefined)
  }
}

export function setDropTarget(target: PaneBarEntry | undefined) {
  if (dropTargetA.get().target !== target) dropTargetA.set({target})
}

/** The target if the pane was dropped there; a cancelled drag has none. */
export function takeDropTarget(event: MouseEvent | undefined) {
  const {target} = dropTargetA.get()
  setDropTarget(undefined)
  return event?.type === 'pointerup' ? target : undefined
}

const contains = (rect: DOMRect, {clientX: x, clientY: y}: MouseEvent) =>
  x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom

/**
 * The title bar under the pointer, looking through the dragged pane but not
 * through the others.
 */
export function findDropTarget(
  event: MouseEvent,
  draggedId: string,
): PaneBarEntry | undefined {
  let topmost: PaneBarEntry | undefined
  let topmostLayer = -Infinity
  for (const entry of bars) {
    if (entry.panel.current.panelId === draggedId) continue
    const card = entry.bar.closest<HTMLElement>('[data-pane-card]')
    if (!card || !contains(card.getBoundingClientRect(), event)) continue
    const layer = Number(card.style.zIndex)
    if (layer < topmostLayer) continue
    topmost = entry
    topmostLayer = layer
  }
  return topmost && contains(topmost.bar.getBoundingClientRect(), event)
    ? topmost
    : undefined
}

/** How tall a pane is drawn, also when it's as tall as its content. */
export function drawnPaneHeight({bar, panel}: PaneBarEntry): number {
  const card = bar.closest('[data-pane-card]')
  return card ? getStudioRect(card).height : panel.current.dims.height
}
