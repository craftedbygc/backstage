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

/** Share of the value range left as headroom above and below the curve. */
const EXTREMUM_HEADROOM = 0.1

/**
 * Widens a track's [min, max] so its highest and lowest points (keys and
 * handles) sit inside the graph instead of pinned to its top and bottom
 * edges, and so a flat track (min === max) has a real range to plot in.
 */
export function padExtremums(
  min: number,
  max: number,
): [min: number, max: number] {
  const span = max - min
  if (!Number.isFinite(span) || span <= 0) {
    const centre = Number.isFinite(min) ? min : 0
    const half = Math.max(Math.abs(centre) * 0.1, 0.5)
    return [centre - half, centre + half]
  }
  const pad = span * EXTREMUM_HEADROOM
  return [min - pad, max + pad]
}
