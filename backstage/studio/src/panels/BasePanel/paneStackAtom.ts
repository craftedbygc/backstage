import {Atom} from '@unseenco/backstage/dataverse'

/**
 * Floating panes' stacking: the panel ids pressed so far, last pressed last
 * (on top). Not persisted: after a reload the panes start in their default
 * order.
 *
 * The layer numbers, and where the toolbar (below the panes) and portal
 * layer (above them) sit, are in styles/layers.ts.
 */
export const paneStackA = new Atom<string[]>([])

/** Raise a floating pane above the others. */
export function bringPaneToFront(panelId: string) {
  const stack = paneStackA.get()
  if (stack[stack.length - 1] === panelId) return
  paneStackA.set([...stack.filter((id) => id !== panelId), panelId])
}
