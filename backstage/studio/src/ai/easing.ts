import {EASING_PRESETS} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {AiToolError} from './errors'

/** Cubic bezier handles of a tween: [x1, y1, x2, y2]. */
export type Bezier = [number, number, number, number]

export type ResolvedEasing =
  | {kind: 'bezier'; bezier: Bezier; name?: string}
  | {kind: 'hold'}
  | {kind: 'bounce'}
  | {kind: 'elastic'}

/** The bezier Studio gives a new keyframe: handles [0.5, 1, 0.5, 0]. */
export const DEFAULT_BEZIER: Bezier = [0.5, 0, 0.5, 1]

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '')
}

/**
 * Presets by name. The curves come from the Studio curve editor's presets
 * ("Quad Out" becomes quadOut), plus the CSS keywords.
 */
export const BEZIER_PRESETS: Record<string, Bezier> = (() => {
  const out: Record<string, Bezier> = {}
  for (const {label, value} of EASING_PRESETS) {
    const words = label.split(' ')
    // "linear", "In Out" and "Hold" are handled below.
    if (words.length < 2 || label === 'In Out') continue
    const [family, ...rest] = words
    const name = family.toLowerCase() + rest.join('')
    const nums = value.split(',').map((v) => Number(v.trim()))
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
      out[name] = nums as Bezier
    }
  }
  out.linear = [0.5, 0.5, 0.5, 0.5]
  out.easeIn = [0.42, 0, 1, 1]
  out.easeOut = [0, 0, 0.58, 1]
  out.easeInOut = [0.42, 0, 0.58, 1]
  return out
})()

const MULTI_KEYFRAME_EASINGS: Record<string, 'bounce' | 'elastic'> = {
  bounce: 'bounce',
  bounceout: 'bounce',
  elastic: 'elastic',
  elasticout: 'elastic',
}

function easingNames(): string[] {
  return [...Object.keys(BEZIER_PRESETS), 'hold', 'bounce', 'elastic']
}

export function resolveEasing(arg: unknown, argPath: string): ResolvedEasing {
  if (Array.isArray(arg)) {
    const [x1, y1, x2, y2] = arg as number[]
    if (
      arg.length !== 4 ||
      !arg.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      throw new AiToolError('INVALID_ARGS', 'A bezier is four numbers', {
        path: argPath,
      })
    }
    if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
      throw new AiToolError(
        'OUT_OF_RANGE',
        'Bezier x1 and x2 must be between 0 and 1',
        {path: argPath},
      )
    }
    return {kind: 'bezier', bezier: [x1, y1, x2, y2]}
  }
  if (typeof arg === 'string') {
    const n = normalizeName(arg)
    if (n === 'hold' || n === 'step' || n === 'none') return {kind: 'hold'}
    const multi = MULTI_KEYFRAME_EASINGS[n]
    if (multi) return {kind: multi}
    const name = Object.keys(BEZIER_PRESETS).find((k) => normalizeName(k) === n)
    if (name) {
      return {kind: 'bezier', bezier: [...BEZIER_PRESETS[name]] as Bezier, name}
    }
  }
  throw new AiToolError(
    'INVALID_ARGS',
    `Unknown easing ${JSON.stringify(arg)}`,
    {
      path: argPath,
      hint: `Use one of ${easingNames().join(
        ', ',
      )}, or a bezier [x1, y1, x2, y2].`,
    },
  )
}

/** Name of a preset matching a bezier, if one is close enough. */
function nameOfBezier(b: Bezier): string | undefined {
  for (const [name, p] of Object.entries(BEZIER_PRESETS)) {
    if (p.every((v, i) => Math.abs(v - b[i]) < 0.02)) return name
  }
  return undefined
}

/** How the tween from `kf` to `next` eases, for read tools. */
export function describeTween(
  kf: Keyframe,
  next: Keyframe | undefined,
): string | Bezier | undefined {
  if (!next) return undefined
  if (!kf.connectedRight) return 'none (holds until the next keyframe)'
  if (kf.type === 'hold') return 'hold'
  const b: Bezier = [
    kf.handles[2],
    kf.handles[3],
    next.handles[0],
    next.handles[1],
  ]
  return describeBezier(b)
}

/** A preset's name, or the rounded numbers. */
export function describeBezier(b: Bezier): string | Bezier {
  return (
    nameOfBezier(b) ?? (b.map((v) => Math.round(v * 1000) / 1000) as Bezier)
  )
}

/**
 * A point of an expanded tween: where it sits (0 to 1 of the tween's
 * duration), how far the value has gone (0 is the start value, 1 the end
 * value), and the bezier of the tween leaving it.
 */
type ExpandedPoint = {u: number; f: number; bezier?: Bezier}

const QUAD_IN: Bezier = [1 / 3, 0, 2 / 3, 1 / 3]
const QUAD_OUT: Bezier = [1 / 3, 2 / 3, 2 / 3, 1]
const SINE_OUT: Bezier = [0.39, 0.575, 0.565, 1]
const SINE_IN_OUT: Bezier = [0.445, 0.05, 0.55, 0.95]

/**
 * Bounce and elastic as several keyframes. The points include both ends; the
 * last one has no bezier. Bounce follows Penner's bounce-out with exact
 * quadratic arcs; elastic places a keyframe at each swing of Penner's
 * elastic-out and eases between them.
 */
export function expandMultiKeyframeEasing(
  kind: 'bounce' | 'elastic',
): ExpandedPoint[] {
  if (kind === 'bounce') {
    const d = 2.75
    return [
      {u: 0, f: 0, bezier: QUAD_IN},
      {u: 1 / d, f: 1, bezier: QUAD_OUT},
      {u: 1.5 / d, f: 0.75, bezier: QUAD_IN},
      {u: 2 / d, f: 1, bezier: QUAD_OUT},
      {u: 2.25 / d, f: 0.9375, bezier: QUAD_IN},
      {u: 2.5 / d, f: 1, bezier: QUAD_OUT},
      {u: 2.625 / d, f: 0.984375, bezier: QUAD_IN},
      {u: 1, f: 1},
    ]
  }
  const points: ExpandedPoint[] = [{u: 0, f: 0, bezier: SINE_OUT}]
  for (let k = 0; k < 5; k++) {
    const u = 0.15 + 0.15 * k
    const sign = k % 2 === 0 ? 1 : -1
    points.push({u, f: 1 + sign * Math.pow(2, -10 * u), bezier: SINE_IN_OUT})
  }
  points.push({u: 1, f: 1})
  return points
}

/** Penner's curves, for tests and for checking the expansion. */
export function pennerBounceOut(t: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (t < 1 / d1) return n1 * t * t
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375
  return n1 * (t -= 2.625 / d1) * t + 0.984375
}
