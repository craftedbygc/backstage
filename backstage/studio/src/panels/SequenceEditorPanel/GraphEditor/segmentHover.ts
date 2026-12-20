/**
 * Which graph editor segments show their bezier handles on hover.
 *
 * Hovering a curve, a key or a handle marks its segment (`[data-ge-seg]`)
 * with `data-hover`; a key also marks the segment before it, which holds the
 * key's incoming handle. The mark stays while the pointer crosses empty
 * space, so a handle off the curve can be reached, and moves when another
 * segment is hovered. Leaving the graph editor clears it. This is DOM-only:
 * hovering re-renders nothing.
 */

let hovered: Element[] = []

function setHovered(next: Element[]) {
  for (const el of hovered)
    if (!next.includes(el)) el.removeAttribute('data-hover')
  for (const el of next) el.setAttribute('data-hover', '')
  hovered = next
}

export function hoverGraphSegmentsAt(target: EventTarget | null): void {
  if (!(target instanceof Element)) return
  const seg = target.closest('[data-ge-seg]')
  // Empty space: keep the last segment.
  if (!seg) return
  const next = [seg]
  if (target.closest('[data-ge-key]')) {
    const prev = seg.previousElementSibling
    if (prev?.hasAttribute('data-ge-seg')) next.push(prev)
  }
  setHovered(next)
}

export function clearGraphSegmentHover(): void {
  setHovered([])
}
