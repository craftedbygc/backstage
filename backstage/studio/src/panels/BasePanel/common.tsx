import type React from 'react'

export const panelZIndexes = {
  get outlinePanel() {
    return 1
  },

  get propsPanel() {
    return panelZIndexes.outlinePanel
  },

  get sequenceEditorPanel() {
    return this.outlinePanel - 1
  },

  get toolbar() {
    return this.outlinePanel + 1
  },

  get pluginPanes() {
    return this.sequenceEditorPanel - 1
  },
}

/**
 * How far a floating pane may leave the window: at least this much of its
 * bar stays on screen sideways (the grip when it's off the right, the bar's
 * end when it's off the left), so it can always be grabbed back. Vertically
 * the bar stays wholly inside the window (it may sit over the toolbar,
 * which draws below it).
 */
export const floatingPaneMinVisibleWidth = 80

/** A floating pane's title bar height (`.fp-bar`). */
export const floatingPaneBarHeight = 34

/**
 * The part of the window panes can sit in: the window less the page's
 * scrollbars (Studio's overlay doesn't cover them).
 */
export function paneViewportSize(): {width: number; height: number} {
  if (typeof document === 'undefined') return {width: 1920, height: 1080}
  const root = document.documentElement
  return {
    width: root.clientWidth || window.innerWidth,
    height: root.clientHeight || window.innerHeight,
  }
}

/**
 * Where a floating pane may sit: its bar in the window, at least
 * `floatingPaneMinVisibleWidth` of it sideways.
 */
export function clampFloatingPanePosition(
  pos: {left: number; top: number},
  paneWidth: number,
  viewport: {width: number; height: number} = paneViewportSize(),
  barHeight: number = floatingPaneBarHeight,
): {left: number; top: number} {
  const keep = Math.min(floatingPaneMinVisibleWidth, paneWidth)
  return {
    left: Math.min(
      Math.max(pos.left, keep - paneWidth),
      Math.max(0, viewport.width - keep),
    ),
    top: Math.min(
      Math.max(pos.top, 0),
      Math.max(0, viewport.height - barHeight),
    ),
  }
}

/** A floating card's inline placement and size, at its dims. */
export function floatingCardStyle(dims: {
  left: number
  top: number
  width: number
  height: number
}): React.CSSProperties {
  return {
    left: dims.left,
    top: dims.top,
    right: 'auto',
    width: dims.width,
    height: dims.height,
  }
}

// the minimum visible width or height when the panel is partially offscreen
export const minVisibleSize = 100
