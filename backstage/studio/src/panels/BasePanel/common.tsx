import type React from 'react'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'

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
const floatingPaneMinVisibleWidth = 80

/** A floating pane's title bar height (`.fp-bar`). */
export const floatingPaneBarHeight = 34

/**
 * The part of the window panes can sit in: the window less the page's
 * scrollbars (Studio's overlay doesn't cover them), in Studio px.
 */
export function paneViewportSize(): {width: number; height: number} {
  if (typeof document === 'undefined') return {width: 1920, height: 1080}
  const root = document.documentElement
  return {
    width: toStudioPx(root.clientWidth || window.innerWidth),
    height: toStudioPx(root.clientHeight || window.innerHeight),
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

/**
 * A stored position's edges in pixels from the window's top left, for a
 * window of `windowDims`. Reads either unit.
 */
export const panelPositionToEdges = (
  {edges, unit}: PanelPosition,
  windowDims: {height: number; width: number},
): {left: number; right: number; top: number; bottom: number} => {
  const toPx = (distance: number, size: number) =>
    unit === 'px' ? distance : size * distance
  const fromStart = (
    edge: {from: string; distance: number},
    start: string,
    size: number,
  ) =>
    Math.floor(
      edge.from === start
        ? toPx(edge.distance, size)
        : size - toPx(edge.distance, size),
    )
  return {
    left: fromStart(edges.left, 'screenLeft', windowDims.width),
    right: fromStart(edges.right, 'screenLeft', windowDims.width),
    top: fromStart(edges.top, 'screenTop', windowDims.height),
    bottom: fromStart(edges.bottom, 'screenTop', windowDims.height),
  }
}

/** The space floating panes keep from the window's edges by default. */
export const floatingPaneGutter = 10

/**
 * A floating card's inline placement and size, from its panel. A content-
 * sized pane (`autoHeight`) gets only a max height.
 */
export function floatingCardStyle(panel: {
  dims: {left: number; top: number; width: number; height: number}
  autoHeight?: boolean
  maxHeight?: number
}): React.CSSProperties {
  const {dims, autoHeight = false, maxHeight = Infinity} = panel
  return {
    left: dims.left,
    top: dims.top,
    right: 'auto',
    width: dims.width,
    height: autoHeight ? undefined : dims.height,
    maxHeight: Number.isFinite(maxHeight) ? maxHeight : undefined,
  }
}

// the minimum visible width or height when the panel is partially offscreen
export const minVisibleSize = 100
