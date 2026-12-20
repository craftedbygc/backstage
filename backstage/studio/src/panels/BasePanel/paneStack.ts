import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import {useCallback} from 'react'
import {usePanel} from './BasePanel'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'

/**
 * Floating panes' stacking: the panel ids pressed so far, last pressed last
 * (on top). Not persisted: after a reload the panes start in their default
 * order.
 *
 * The layer numbers, and where the toolbar (below the panes) and portal
 * layer (above them) sit, are in styles/layers.ts.
 */
const paneStackA = new Atom<string[]>([])

/** Default order, before any pane is pressed: later ones draw on top. */
export const floatingPaneBaseZIndex = {
  pluginPanes: studioLayers.floatingPluginPane,
  sequenceEditorPanel: studioLayers.floatingSequencer,
  outlinePanel: studioLayers.floatingSidePane,
  propsPanel: studioLayers.floatingSidePane,
} as const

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
    // Capped below the portal layer, however long the stack gets.
    zIndex:
      index < 0
        ? baseZIndex
        : Math.min(
            studioLayers.floatingPaneRaised + index,
            studioLayers.floatingPaneMax,
          ),
    onPointerDownCapture: enabled ? onPointerDownCapture : undefined,
  }
}
