import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import {useCallback} from 'react'
import {usePanel} from './BasePanel'

/**
 * Floating panes' stacking: the panel ids pressed so far, last pressed last
 * (on top). Not persisted: after a reload the panes start in their default
 * order.
 *
 * All floating panes sit in UIRoot's layer under the floating toolbar
 * (z-index 100, toolbar.module.css); menus, popovers and the keyframe pill
 * are in the portal layer above all of it.
 */
const paneStackA = new Atom<string[]>([])

/** Default order, before any pane is pressed: later ones draw on top. */
export const floatingPaneBaseZIndex = {
  pluginPanes: 10,
  sequenceEditorPanel: 11,
  outlinePanel: 12,
  propsPanel: 12,
} as const

/** Pressed panes stack from here up, above every default. */
const raisedFrom = 20

/** Raise a floating pane above the others. */
export function bringPaneToFront(panelId: string) {
  const stack = paneStackA.get()
  if (stack[stack.length - 1] === panelId) return
  paneStackA.set([...stack.filter((id) => id !== panelId), panelId])
}

/**
 * The current BasePanel's floating layer: its z-index, and a capture-phase
 * pointerdown handler that brings it to the front (so a press anywhere on
 * it counts, even where a child stops the event).
 */
export function useFloatingPaneLayer(
  baseZIndex: number,
  enabled: boolean = true,
): {
  zIndex: number
  onPointerDownCapture: (() => void) | undefined
} {
  const {panelId} = usePanel()
  const stack = useVal(paneStackA.pointer)
  const index = stack.indexOf(panelId)
  const onPointerDownCapture = useCallback(
    () => bringPaneToFront(panelId),
    [panelId],
  )
  return {
    zIndex: index < 0 ? baseZIndex : raisedFrom + index,
    onPointerDownCapture: enabled ? onPointerDownCapture : undefined,
  }
}
