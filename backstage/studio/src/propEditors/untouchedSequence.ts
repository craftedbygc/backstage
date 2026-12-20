// Keep in sync with `defaultEmptySequence` in core's sequenceVariants.ts.
export const DEFAULT_SEQUENCE_LENGTH = 10
export const DEFAULT_SEQUENCE_SUB_UNITS = 30

/**
 * Core creates a default empty sequence as a side effect of touching tracks
 * (and resetting a prop leaves it behind), so a missing sequence and an
 * untouched default one are equivalent: default length and sub-units, and no
 * tracks with anything in them.
 */
export function isUntouchedDefaultSequence(sequence: unknown): boolean {
  if (!sequence || typeof sequence !== 'object') return false
  const s = sequence as {
    length?: unknown
    subUnitsPerUnit?: unknown
    tracksByObject?: Record<
      string,
      {trackData?: object; trackIdByPropPath?: object} | undefined
    >
  }
  if (
    s.length !== DEFAULT_SEQUENCE_LENGTH ||
    s.subUnitsPerUnit !== DEFAULT_SEQUENCE_SUB_UNITS
  ) {
    return false
  }
  return Object.values(s.tracksByObject ?? {}).every(
    (t) =>
      !t ||
      (Object.keys(t.trackData ?? {}).length === 0 &&
        Object.keys(t.trackIdByPropPath ?? {}).length === 0),
  )
}
