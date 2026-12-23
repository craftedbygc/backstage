/**
 * Where the remote editor popup was last left, so it opens there again. Kept in
 * `localStorage`, which the popup and the window that opens it share.
 */
export type WindowPlacement = {
  left: number
  top: number
  /** Inner size, which is what `window.open()` takes. */
  width: number
  height: number
}

type ScreenInfo = {
  availLeft?: number
  availTop?: number
  availWidth: number
  availHeight: number
  /** `false` when there is only one monitor. Chromium only. */
  isExtended?: boolean
}

export const PLACEMENT_KEY = 'backstage-studio.remoteEditorWindow'

const MIN_WIDTH = 200
const MIN_HEIGHT = 150

/** A minimised window reports no size, or a position far off every screen. */
function isUsable(p: Partial<WindowPlacement> | null): p is WindowPlacement {
  return (
    !!p &&
    [p.left, p.top, p.width, p.height].every(Number.isFinite) &&
    p.width! >= MIN_WIDTH &&
    p.height! >= MIN_HEIGHT &&
    p.left! > -30000 &&
    p.top! > -30000
  )
}

export function savePlacement(win: Window): void {
  const placement = {
    left: win.screenX,
    top: win.screenY,
    width: win.innerWidth,
    height: win.innerHeight,
  }
  if (!isUsable(placement)) return
  try {
    win.localStorage.setItem(PLACEMENT_KEY, JSON.stringify(placement))
  } catch {
    // Storage is blocked or full: the window opens in its default place.
  }
}

/**
 * The saved placement, or `undefined` if there is none to use. With a single
 * monitor it is moved and shrunk to fit on it, in case it was saved on one
 * that has since been unplugged. With several, only the browser knows where
 * they are, and it keeps popups on them.
 */
export function loadPlacement(screen: ScreenInfo): WindowPlacement | undefined {
  let saved: Partial<WindowPlacement> | null
  try {
    saved = JSON.parse(localStorage.getItem(PLACEMENT_KEY) ?? 'null')
  } catch {
    return undefined
  }
  if (!isUsable(saved)) return undefined
  if (screen.isExtended !== false) return saved

  const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), Math.max(min, max))
  const x = screen.availLeft ?? 0
  const y = screen.availTop ?? 0
  const width = Math.min(saved.width, screen.availWidth)
  const height = Math.min(saved.height, screen.availHeight)
  return {
    left: clamp(saved.left, x, x + screen.availWidth - width),
    top: clamp(saved.top, y, y + screen.availHeight - height),
    width,
    height,
  }
}
