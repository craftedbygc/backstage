import type React from 'react'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'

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
 * Floating panes stay below the toolbar's capsules (their 10px inset plus the
 * toolbar row), so a pane's bar is never hidden under them.
 */
export const floatingPaneMinTop = 10 + studioTokenDefaults.toolbarHeight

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
 * A floating card's inline placement: at its dims, and no taller than the
 * room left below it (with the tray's 10px inset), so a card moved down
 * shrinks and scrolls instead of running off the window.
 */
export function floatingCardStyle(dims: {
  left: number
  top: number
}): React.CSSProperties {
  return {
    left: dims.left,
    top: dims.top,
    right: 'auto',
    maxHeight: `max(120px, min(calc(100% - var(--studio-tb-h) - 40px), calc(100% - ${
      dims.top + 10
    }px)))`,
  }
}

// the minimum visible width or height when the panel is partially offscreen
export const minVisibleSize = 100
