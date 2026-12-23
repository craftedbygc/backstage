import UnitBezier from 'timing-function/lib/UnitBezier'

const KEYWORDS: Record<string, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
}

const SOLVER_EPSILON = 1e-7

/** Splits `name(a, b)` into its arguments. */
const argumentsOf = (easing: string, name: string): string[] | undefined =>
  easing.startsWith(`${name}(`)
    ? easing.slice(name.length + 1, easing.lastIndexOf(')')).split(',')
    : undefined

/** The curve through the points of a CSS `linear()`, `0, 0.5 20%, 1`. */
function parseLinear(stops: string[]): ((time: number) => number) | undefined {
  const points: Array<{x: number | undefined; y: number}> = []
  for (const stop of stops) {
    const [y, ...positions] = stop
      .trim()
      .split(/\s+/)
      .map((part) => parseFloat(part))
    if (!Number.isFinite(y)) return undefined
    if (positions.length === 0) points.push({x: undefined, y: y!})
    for (const x of positions) points.push({x: x / 100, y: y!})
  }
  if (points.length < 2) return undefined
  points[0]!.x ??= 0
  points[points.length - 1]!.x ??= 1
  // Points without a position are spread evenly between those that have one.
  for (let i = 1, known = 0; i < points.length; i++) {
    const x = points[i]!.x
    if (x === undefined) continue
    const from = points[known]!.x!
    for (let j = known + 1; j < i; j++) {
      points[j]!.x = from + ((x - from) * (j - known)) / (i - known)
    }
    known = i
  }
  return (time) => {
    const next = points.findIndex((p) => p.x! >= time)
    if (next === 0) return points[0]!.y
    if (next === -1) return points[points.length - 1]!.y
    const a = points[next - 1]!
    const b = points[next]!
    return a.y + ((b.y - a.y) * (time - a.x!)) / (b.x! - a.x! || 1)
  }
}

/**
 * The curve of a CSS easing, as native animations report it. Undefined for a linear
 * one, for `steps()` and for what it can't read.
 */
export function parseCssEasing(
  easing: string,
): ((time: number) => number) | undefined {
  const stops = argumentsOf(easing, 'linear')
  if (stops) return parseLinear(stops)
  const bezier =
    KEYWORDS[easing] ??
    argumentsOf(easing, 'cubic-bezier')?.map((n) => parseFloat(n))
  if (bezier?.length !== 4 || !bezier.every(Number.isFinite)) return undefined
  const [x1, y1, x2, y2] = bezier as [number, number, number, number]
  const solver = new UnitBezier(x1, y1, x2, y2)
  return (time) => solver.solve(time, SOLVER_EPSILON)
}
