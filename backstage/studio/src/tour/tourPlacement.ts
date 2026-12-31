type Size = {width: number; height: number}
export type Box = Size & {left: number; top: number}

/** Between the card and what it points at, or the window's edge. */
const GAP = 12
/** How far the ring is outside what it's around. */
const RING = 3

/** The box around all of them. */
export function boxAround(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.left))
  const top = Math.min(...boxes.map((b) => b.top))
  return {
    left,
    top,
    width: Math.max(...boxes.map((b) => b.left + b.width)) - left,
    height: Math.max(...boxes.map((b) => b.top + b.height)) - top,
  }
}

/** The ring around a target, kept inside the window. */
export function placeRing(target: Box, view: Size): Box {
  const left = Math.max(1, target.left - RING)
  const top = Math.max(1, target.top - RING)
  return {
    left,
    top,
    width: Math.min(view.width - 1, target.left + target.width + RING) - left,
    height: Math.min(view.height - 1, target.top + target.height + RING) - top,
  }
}

/** Where the card goes: beside its target, or else in the window's centre. */
export function placeCard(
  target: Box | undefined,
  card: Size,
  view: Size,
): {left: number; top: number} {
  const clampLeft = (left: number) =>
    Math.max(GAP, Math.min(left, view.width - card.width - GAP))
  const clampTop = (top: number) =>
    Math.max(GAP, Math.min(top, view.height - card.height - GAP))
  if (!target) {
    return {
      left: clampLeft((view.width - card.width) / 2),
      top: clampTop((view.height - card.height) / 2),
    }
  }

  const right = target.left + target.width
  const bottom = target.top + target.height
  // Lined up with the start of a bigger target, and the middle of a smaller one.
  const alongX = clampLeft(
    target.width > card.width
      ? target.left
      : target.left + (target.width - card.width) / 2,
  )
  const alongY = clampTop(
    target.height > card.height
      ? target.top
      : target.top + (target.height - card.height) / 2,
  )
  const sides = {
    right: {
      room: view.width - right,
      needs: card.width,
      at: {left: right + GAP, top: alongY},
    },
    left: {
      room: target.left,
      needs: card.width,
      at: {left: target.left - card.width - GAP, top: alongY},
    },
    bottom: {
      room: view.height - bottom,
      needs: card.height,
      at: {left: alongX, top: bottom + GAP},
    },
    top: {
      room: target.top,
      needs: card.height,
      at: {left: alongX, top: target.top - card.height - GAP},
    },
  }
  // Beside it, so that the rest of its pane stays in view. Not for the toolbar,
  // where the card would cover the other buttons, nor for a wide sequencer.
  const isInToolbar = bottom < card.height / 2
  const isWide = target.width > view.width / 2
  const order =
    isInToolbar || isWide
      ? [sides.bottom, sides.top, sides.right, sides.left]
      : [sides.right, sides.left, sides.bottom, sides.top]
  const side = order.find(({room, needs}) => room >= needs + 2 * GAP)
  if (side) return side.at
  // It fills the window: over it, in the corner furthest from its title.
  return {
    left: clampLeft(right - card.width - GAP),
    top: clampTop(bottom - card.height - GAP),
  }
}
