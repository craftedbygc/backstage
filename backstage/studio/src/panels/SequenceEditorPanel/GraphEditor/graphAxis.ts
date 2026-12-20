/** What the graph editor's value axis shows: one track's values. */
export type GraphAxis = {
  /** The prop's path, e.g. `pos.x`. */
  label: string
  /** The track's colour. */
  color: string
  /** From the graph's 0..1 height to the prop's values. */
  toValueSpace: (extremum: number) => number
}

/** A value for the axis: fewer decimals as the number grows. */
export function formatAxisValue(value: number): string {
  if (!Number.isFinite(value)) return ''
  const abs = Math.abs(value)
  const decimals = abs >= 100 ? 0 : abs >= 10 ? 1 : 2
  const fixed = value.toFixed(decimals)
  const trimmed = decimals > 0 ? fixed.replace(/\.?0+$/, '') : fixed
  return trimmed === '-0' ? '0' : trimmed
}
