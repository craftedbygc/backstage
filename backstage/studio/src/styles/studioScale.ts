import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'

/**
 * Studio's UI scale. The token sheet puts it on `:host` as CSS `zoom`, so
 * everything in a Studio shadow root is laid out in *Studio px* and drawn
 * scaled. That leaves two units:
 *
 * - **screen px**: pointer events (`clientX`, `movementX`…),
 *   `getBoundingClientRect()`, `window.innerWidth`, and the host page.
 * - **Studio px**: anything written to a Studio element's style, the stored
 *   pane sizes and the sequencer's layout, plus `offsetWidth`, `clientWidth`,
 *   `scrollLeft` and ResizeObserver's `contentRect`.
 *
 * Convert where the two meet, with the helpers below. `useDrag` already
 * reports Studio px. In CSS, `vw`/`vh` are screen px too: divide them by
 * `var(--studio-scale, 1)`.
 */
const studioScaleA = new Atom<number>(1)

export function getStudioScale(): number {
  return studioScaleA.get()
}

/** Only for the token sheet's `setStudioScale`, which re-emits `zoom`. */
export function storeStudioScale(scale: number): void {
  studioScaleA.set(scale)
}

export function useStudioScale(): number {
  return useVal(studioScaleA.pointer)
}

/** Screen px → Studio px. */
export function toStudioPx(screenPx: number): number {
  return screenPx / getStudioScale()
}

/** An element's (or any screen) rect, in Studio px. */
export function toStudioRect(rect: DOMRect): DOMRect {
  const scale = getStudioScale()
  if (scale === 1) return rect
  const x = rect.left / scale
  const y = rect.top / scale
  const width = rect.width / scale
  const height = rect.height / scale
  const out = {
    x,
    y,
    left: x,
    top: y,
    width,
    height,
    right: x + width,
    bottom: y + height,
  }
  return {...out, toJSON: () => out}
}

/** `getBoundingClientRect()` in Studio px. */
export function getStudioRect(el: Element): DOMRect {
  return toStudioRect(el.getBoundingClientRect())
}

/** The window's inner size, in Studio px. */
export function studioWindowSize(): {width: number; height: number} {
  return {
    width: toStudioPx(window.innerWidth),
    height: toStudioPx(window.innerHeight),
  }
}
