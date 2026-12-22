// Pretty much same code as for keyframe and similar for playhead.
// Consider if we should unify the implementations.
// - See "useLockFrameStampPosition"
// - Also see "pointerPositionInUnitSpace" for a related impl (for different problem)
const POSITION_SNAP_ATTR = 'data-pos'

/** Marks the playhead's own `[data-pos]` elements (head and line). */
const PLAYHEAD_ATTR = 'data-playhead'

function findSnapTargetFromElement(
  start: Element | null,
  ignore?: Element | null,
  ignorePlayhead?: boolean,
): Element | null {
  let el: Element | null = start
  while (el) {
    if (
      el !== ignore &&
      !(ignorePlayhead && el.hasAttribute(PLAYHEAD_ATTR)) &&
      el.hasAttribute(POSITION_SNAP_ATTR)
    ) {
      return el
    }
    el = el.parentElement
  }
  return null
}

/**
 * Uses `[data-pos]` attribute to understand potential snap targets.
 */
const DopeSnap = {
  checkIfMouseEventSnapToPos(
    event: MouseEvent,
    options?: {
      ignore?: Element | null
      /**
       * Don't snap to the playhead itself. A drag that moves the playhead
       * must not, or the playhead under the cursor pins itself in place
       * until the cursor outruns it.
       */
      ignorePlayhead?: boolean
    },
  ): number | null {
    // Prefer hit-testing under the cursor. During pointer capture, composedPath()
    // points at the capture target rather than the element under the pointer.
    const underCursor = document.elementFromPoint(event.clientX, event.clientY)
    let snapTarget = findSnapTargetFromElement(
      underCursor,
      options?.ignore,
      options?.ignorePlayhead,
    )

    if (!snapTarget) {
      snapTarget =
        event
          .composedPath()
          .find(
            (el): el is Element =>
              el instanceof Element &&
              el !== options?.ignore &&
              !(options?.ignorePlayhead && el.hasAttribute(PLAYHEAD_ATTR)) &&
              el.hasAttribute(POSITION_SNAP_ATTR),
          ) ?? null
    }

    if (snapTarget) {
      const snapPos = parseFloat(snapTarget.getAttribute(POSITION_SNAP_ATTR)!)
      if (isFinite(snapPos)) {
        return snapPos
      }
    }

    return null
  },

  /**
   * Use as a spread in a React element
   *
   * @example
   * ```tsx
   * <div {...DopeSnap.includePositionSnapAttrs(10)}/>
   * ```
   */
  includePositionSnapAttrs(position: number) {
    return {[POSITION_SNAP_ATTR]: position}
  },

  /** Spread on the playhead's elements so drags can skip them. */
  playheadAttrs() {
    return {[PLAYHEAD_ATTR]: ''}
  },
}

export default DopeSnap
