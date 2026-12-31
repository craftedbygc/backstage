import {
  decorateRgba,
  interpolateRgba,
  parseHexKeepingAlpha,
  sanitizeRgba,
} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'

/** One colour of a gradient, and where it is. */
export type GradientStop = {
  color: Rgba
  /** From 0, the start, to 1, the end. */
  at: number
}

/**
 * The value of a `types.gradient()` prop: two or more stops, in order. As text
 * it's a list of CSS colour stops, `#ff0000 0%, #0000ff 100%`, for any of CSS's
 * gradients.
 */
export type Gradient = GradientStop[]

/** What `types.gradient()` takes: stops in any order. Colours can be hex text. */
export type GradientInput = ReadonlyArray<{color: Rgba | string; at: number}>

// One function for all gradients, as for colours.
function gradientToString(this: Gradient): string {
  return this.map(
    ({color, at}) => `${color} ${Number((at * 100).toFixed(2))}%`,
  ).join(', ')
}

/** Gives stops the `toString()` of a gradient. Returns them. */
export function decorateGradient(stops: Gradient): Gradient {
  stops.toString = gradientToString
  return stops
}

/** A gradient from saved JSON, or `undefined` if it isn't one. Holds no reference to `json`. */
export function toGradient(json: unknown): Gradient | undefined {
  if (!Array.isArray(json) || json.length < 2) return undefined
  const stops: Gradient = []
  for (const stop of json) {
    const color =
      typeof stop?.color === 'string'
        ? parseHexKeepingAlpha(stop.color, 1)
        : sanitizeRgba(stop?.color)
    if (!color || !Number.isFinite(stop.at)) return undefined
    stops.push({
      color: decorateRgba(color),
      at: Math.min(1, Math.max(0, stop.at)),
    })
  }
  return decorateGradient(stops.sort((a, b) => a.at - b.at))
}

/** Whether a value is a gradient's, saved or not. */
export const isGradientValue = (value: unknown): value is Gradient =>
  toGradient(value) !== undefined

/** The gradient as plain JSON, to save. */
export const gradientToJson = (stops: Gradient): Gradient =>
  stops.map((stop) => {
    if (typeof stop.color === 'string') return stop
    const {r, g, b, a} = stop.color
    return {...stop, color: {r, g, b, a}}
  })

/** Between two stops, as CSS does it: a transparent colour doesn't tint the other one. */
function mixStops(left: Rgba, right: Rgba, t: number): Rgba {
  const a = left.a + (right.a - left.a) * t
  // How much of the color is the right one's
  const share = a === 0 ? t : (right.a * t) / a
  const mix = (from: number, to: number) => from + (to - from) * share
  return decorateRgba({
    r: mix(left.r, right.r),
    g: mix(left.g, right.g),
    b: mix(left.b, right.b),
    a,
  })
}

/** `isBefore`: where two stops are in one place, the color that ends there. */
function colorAt(stops: Gradient, at: number, isBefore = false): Rgba {
  let i = 0
  while (
    i < stops.length &&
    (isBefore ? stops[i].at < at : stops[i].at <= at)
  ) {
    i++
  }
  if (i === 0) return stops[0].color
  const left = stops[i - 1]
  if (i === stops.length) return left.color
  const right = stops[i]
  return mixStops(
    left.color,
    right.color,
    (at - left.at) / (right.at - left.at),
  )
}

/**
 * The colour of a gradient at one place, as CSS draws it. For what CSS doesn't
 * draw: a canvas, a particle, a bar of a chart.
 *
 * @example
 * ```ts
 * import {sampleGradient} from '@unseenco/backstage'
 *
 * context.fillStyle = String(sampleGradient(look.value.colors, speed / maxSpeed))
 * ```
 *
 * @param gradient - The value of a `types.gradient()` prop
 * @param at - From 0, the start, to 1, the end
 */
export const sampleGradient = (gradient: Gradient, at: number): Rgba =>
  colorAt(gradient, at)

/**
 * Two gradients that look like `left` and `right` and have the same number of
 * stops, in the same places if they didn't have the same number to begin with.
 */
function alignStops(left: Gradient, right: Gradient): [Gradient, Gradient] {
  if (left.length === right.length) return [left, right]

  const places = [...new Set([...left, ...right].map(({at}) => at))].sort(
    (a, b) => a - b,
  )
  const isEdge = (at: number) =>
    [left, right].some(
      (stops) => stops.filter((stop) => stop.at === at).length > 1,
    )
  const spread = (stops: Gradient) =>
    places.flatMap((at) => [
      ...(isEdge(at) ? [{color: colorAt(stops, at, true), at}] : []),
      {color: colorAt(stops, at), at},
    ])
  return [spread(left), spread(right)]
}

const aligned = new WeakMap<
  Gradient,
  {right: Gradient; stops: [Gradient, Gradient]}
>()

/**
 * With the same number of stops, each one moves and changes colour. With
 * another number, one gradient fades into the other.
 */
export function interpolateGradient(
  left: Gradient,
  right: Gradient,
  progression: number,
): Gradient {
  // Without the stops that were added to fade
  if (progression === 0) return left
  if (progression === 1) return right

  // A segment of a track interpolates between the same two on every frame
  let pair = aligned.get(left)
  if (pair?.right !== right) {
    pair = {right, stops: alignStops(left, right)}
    aligned.set(left, pair)
  }
  const [from, to] = pair.stops
  let last = 0
  return decorateGradient(
    from.map(({color, at}, i) => {
      // An ease that overshoots could carry a stop past its neighbour
      last = Math.min(1, Math.max(last, at + (to[i].at - at) * progression))
      return {color: interpolateRgba(color, to[i].color, progression), at: last}
    }),
  )
}
