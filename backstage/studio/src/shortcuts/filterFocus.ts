/**
 * The "/" shortcut focuses the filter field of the pane the pointer is over.
 * Each filter field registers itself here; Studio's panes need no markers,
 * because a field's pane is the largest element around it that holds no other
 * field.
 */

const fields: HTMLInputElement[] = []

/** Registers a mounted filter field. Returns its cleanup. */
export function registerFilterField(input: HTMLInputElement): () => void {
  fields.push(input)
  return () => {
    const i = fields.indexOf(input)
    if (i >= 0) fields.splice(i, 1)
  }
}

let lastPointerPath: EventTarget[] = []

/** Remembers what the pointer was last over. Call from a window listener. */
export function trackPointerPath(e: Event): void {
  lastPointerPath = e.composedPath()
}

function isVisible(input: HTMLInputElement): boolean {
  return input.isConnected && input.getClientRects().length > 0
}

/**
 * The visible field of the pane under `path` (innermost element first), if
 * the path is over exactly one pane's worth of field.
 */
export function pickFilterField(
  path: readonly EventTarget[],
  candidates: readonly HTMLInputElement[],
): HTMLInputElement | undefined {
  for (const el of path) {
    if (!(el instanceof Element)) continue
    const inside = candidates.filter((f) => el.contains(f))
    if (inside.length === 1) return inside[0]
    if (inside.length > 1) return undefined
  }
  return undefined
}

/**
 * Focuses the filter of the pane under the pointer, else the first visible
 * one in document order. Returns false when no filter is on screen.
 */
export function focusFilter(): boolean {
  const visible = fields
    .filter(isVisible)
    .sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
  const input = pickFilterField(lastPointerPath, visible) ?? visible[0]
  if (!input) return false
  input.focus()
  input.select()
  return true
}
