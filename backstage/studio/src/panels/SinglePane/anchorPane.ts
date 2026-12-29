import type {PaneAnchor} from '@unseenco/backstage/studio/utils/studioLayout'
import {
  floatingPaneBarHeight,
  floatingPaneGutter as gutter,
} from '@unseenco/backstage/studio/panels/BasePanel/common'

/** Where the single pane is: how far from which two sides of the window. */
export type PanePlace = {
  x: {from: 'left' | 'right'; distance: number}
  y: {from: 'top' | 'bottom'; distance: number}
}

type Size = {width: number; height: number}

/** How near a side of the window a dragged pane jumps to it. */
const snapDistance = 14

/** Where the option puts the pane. `top` clears what's at the window's top. */
export function placeOfAnchor(anchor: PaneAnchor, top: number): PanePlace {
  if (typeof anchor === 'string') {
    const [y, x] = anchor.split('-') as ['top' | 'bottom', 'left' | 'right']
    return {
      x: {from: x, distance: gutter},
      y: {from: y, distance: y === 'top' ? top : gutter},
    }
  }
  return {
    x:
      anchor.left !== undefined
        ? {from: 'left', distance: anchor.left}
        : {from: 'right', distance: anchor.right ?? gutter},
    y:
      anchor.top === undefined && anchor.bottom !== undefined
        ? {from: 'bottom', distance: anchor.bottom}
        : {from: 'top', distance: anchor.top ?? top},
  }
}

const isNear = (a: number, b: number) => Math.abs(a - b) <= snapDistance

/**
 * The place of a pane dragged to `left`, `top`. It stays in the window, snaps to
 * its sides, and is measured from the nearest ones, so that it stays there when
 * the window resizes. One that's in the lower half, or against the bottom, grows
 * upwards. One that is too tall for the window can be moved as far down as its
 * bar can, and scrolls.
 */
export function placeOfDrag(
  dragged: {left: number; top: number},
  /** With the height of all its content, also when it scrolls. */
  pane: Size,
  viewport: Size,
  /** Where the drag began. The pane doesn't jump up from there to fit. */
  startTop: number = 0,
): PanePlace {
  const maxLeft = Math.max(viewport.width - pane.width, 0)
  const fits = pane.height <= viewport.height - 2 * gutter
  const fittingTop = viewport.height - pane.height
  const maxTop = fits
    ? Math.max(fittingTop, startTop)
    : viewport.height - floatingPaneBarHeight
  let left = Math.min(Math.max(dragged.left, 0), maxLeft)
  let top = Math.min(Math.max(dragged.top, 0), maxTop)

  if (isNear(left, gutter)) left = gutter
  else if (isNear(left, maxLeft - gutter)) left = maxLeft - gutter
  const isAtTop = isNear(top, gutter)
  const isAtBottom = fits && !isAtTop && isNear(top, fittingTop - gutter)
  if (isAtTop) top = gutter
  else if (isAtBottom) top = fittingTop - gutter

  const fromRight = left + pane.width / 2 > viewport.width / 2
  const isLow = top + floatingPaneBarHeight / 2 > viewport.height / 2
  const fromBottom =
    isAtBottom || (fits && !isAtTop && isLow && top <= fittingTop)
  return {
    x: fromRight
      ? {from: 'right', distance: viewport.width - pane.width - left}
      : {from: 'left', distance: left},
    y: fromBottom
      ? {from: 'bottom', distance: fittingTop - top}
      : {from: 'top', distance: top},
  }
}

/**
 * The card's CSS. In percentages, as a page's scrollbar isn't part of what
 * Studio covers. The pane's bar stays in a window that got smaller.
 */
export function placeToStyle(
  {x, y}: PanePlace,
  width: number,
  /** The space to leave at the window's top, for a pane that grows upwards. */
  top: number,
): React.CSSProperties {
  const [dx, dy] = [Math.round(x.distance), Math.round(y.distance)]
  const rest = y.from === 'top' ? gutter : top
  return {
    left: 'auto',
    right: 'auto',
    top: 'auto',
    bottom: 'auto',
    [x.from]: `max(0px, min(${dx}px, 100% - ${width + gutter}px))`,
    [y.from]: `min(${dy}px, 100% - ${floatingPaneBarHeight}px)`,
    width,
    maxWidth: '100%',
    maxHeight: `max(${floatingPaneBarHeight}px, 100% - ${dy + rest}px)`,
  }
}
