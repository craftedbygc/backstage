import {useVal} from '@unseenco/backstage/react'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {useCallback} from 'react'
import {usePanel} from './BasePanel'
import {bringPaneToFront, paneStackA} from './paneStackAtom'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'

/** Default order, before any pane is pressed: later ones draw on top. */
export const floatingPaneBaseZIndex = {
  pluginPanes: studioLayers.floatingPluginPane,
  sequenceEditorPanel: studioLayers.floatingSequencer,
  outlinePanel: studioLayers.floatingSidePane,
  propsPanel: studioLayers.floatingSidePane,
} as const

/**
 * The current BasePanel's floating layer: its z-index, and a capture-phase
 * pointerdown handler that brings it to the front (so a press anywhere on
 * it counts, even where a child stops the event).
 */
export function useFloatingPaneLayer(
  baseZIndex: number,
  enabled: boolean = true,
  /** For a pane that isn't in a `BasePanel`. */
  id?: UIPanelId,
): {
  zIndex: number
  onPointerDownCapture: (() => void) | undefined
} {
  const panel = usePanel()
  const panelId = id ?? panel.panelId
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
