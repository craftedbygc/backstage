import {decorateGradient, sampleGradient} from './gradient'
import type {Gradient, GradientStop} from './gradient'

/** A gradient, and which of its stops is selected. */
export type GradientSelection = {stops: Gradient; index: number}

const round = (at: number) => Math.min(1, Math.max(0, Number(at.toFixed(3))))

/** `stop` is one of `stops`, to select. */
function sortStops(stops: Gradient, stop: GradientStop): GradientSelection {
  // A stop that lands on another one stays on the side it came from
  const sorted = decorateGradient([...stops].sort((a, b) => a.at - b.at))
  return {stops: sorted, index: sorted.indexOf(stop)}
}

/** Moves or recolours the selected stop, which can end up past another one. */
export function changeStop(
  {stops, index}: GradientSelection,
  change: Partial<GradientStop>,
): GradientSelection {
  const stop = {...stops[index], ...change}
  stop.at = round(stop.at)
  return sortStops(
    stops.map((other, i) => (i === index ? stop : other)),
    stop,
  )
}

/** Adds a stop with the colour the gradient has there. */
export function addStop(stops: Gradient, at: number): GradientSelection {
  const stop = {color: sampleGradient(stops, at), at: round(at)}
  return sortStops([...stops, stop], stop)
}

/** Adds one halfway to the next stop, or to the one before if it's the last. */
export function addStopBeside({
  stops,
  index,
}: GradientSelection): GradientSelection {
  const i = Math.min(index, stops.length - 2)
  return addStop(stops, (stops[i].at + stops[i + 1].at) / 2)
}

/** Removes the selected stop, unless there are only two. */
export function removeStop(selection: GradientSelection): GradientSelection {
  const {stops, index} = selection
  if (stops.length <= 2) return selection
  return {
    stops: decorateGradient(stops.filter((_, i) => i !== index)),
    index: Math.min(index, stops.length - 2),
  }
}

/** Where a key moves a stop to, or `undefined` for other keys. */
export function placeAfterKey(
  {key, shiftKey}: {key: string; shiftKey: boolean},
  at: number,
): number | undefined {
  const step = shiftKey ? 0.1 : 0.01
  return {
    ArrowLeft: at - step,
    ArrowDown: at - step,
    ArrowRight: at + step,
    ArrowUp: at + step,
    Home: 0,
    End: 1,
  }[key]
}
