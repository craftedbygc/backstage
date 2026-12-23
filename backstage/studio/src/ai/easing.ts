import {EASING_PRESETS} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import type {
  Keyframe,
  KeyframeEase,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {isValidEase} from '@unseenco/backstage-shared/devServerProtocol'
import {
  BUILT_IN_EASES,
  easePresets,
} from '@unseenco/backstage/studio/easing/easePresets'
import type {Ease} from '@unseenco/backstage/studio/easing/easePresets'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {AiToolError} from './errors'

/** Cubic bezier handles of a tween: [x1, y1, x2, y2]. */
export type Bezier = [number, number, number, number]

export type ResolvedEasing =
  | {kind: 'bezier'; bezier: Bezier; name?: string}
  | {kind: 'hold'}
  | {kind: 'ease'; ease: KeyframeEase; name?: string}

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

/** Springs and bounces by name: "Soft Spring" becomes softSpring. */
const EASE_NAMES: Record<string, KeyframeEase> = Object.fromEntries(
  Object.entries(BUILT_IN_EASES).map(([label, ease]) => [
    label[0].toLowerCase() + label.slice(1).replace(/ /g, ''),
    ease,
  ]),
)

/** Other names people know them by. */
const EASE_ALIASES: Record<string, string> = {
  bounceout: 'bounce',
  elasticout: 'elastic',
}

function easingNames(): string[] {
  return [
    ...Object.keys(BEZIER_PRESETS),
    ...Object.keys(EASE_NAMES),
    'hold',
    ...easePresets.getValue().map(({name}) => JSON.stringify(name)),
  ]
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
  if (arg !== null && typeof arg === 'object') {
    if (isValidEase(arg)) return resolvedFrom(arg)
    throw new AiToolError('INVALID_ARGS', 'Not a valid spring or bounce', {
      path: argPath,
      hint: "Use {type: 'spring', bounce: 0 to 0.95} or {type: 'bounce', count: 1 to 8, height: above 0, up to 0.95}.",
    })
  }
  if (typeof arg === 'string') {
    const wanted = arg.trim().toLowerCase()
    const preset = easePresets
      .getValue()
      .find(({name}) => name.toLowerCase() === wanted)
    if (preset) return resolvedFrom(preset.ease, preset.name)
    const n = normalizeName(arg)
    if (n === 'hold' || n === 'step' || n === 'none') return {kind: 'hold'}
    const easeName = Object.keys(EASE_NAMES).find(
      (k) => normalizeName(k) === (EASE_ALIASES[n] ?? n),
    )
    if (easeName) return resolvedFrom(EASE_NAMES[easeName], easeName)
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
      )}, a bezier [x1, y1, x2, y2], a spring {type: 'spring', bounce} or a bounce {type: 'bounce', count, height}.`,
    },
  )
}

function resolvedFrom(ease: Ease, name?: string): ResolvedEasing {
  return Array.isArray(ease)
    ? {kind: 'bezier', bezier: ease, name}
    : {kind: 'ease', ease, name}
}

/** Name of a preset matching a bezier, if one is close enough. */
function nameOfBezier(b: Bezier): string | undefined {
  const matches = (p: Bezier) => p.every((v, i) => Math.abs(v - b[i]) < 0.02)
  for (const [name, p] of Object.entries(BEZIER_PRESETS)) {
    if (matches(p)) return name
  }
  return easePresets
    .getValue()
    .find(({ease}) => Array.isArray(ease) && matches(ease))?.name
}

/** Name of a preset with the same settings, if there is one. */
function nameOfEase(ease: KeyframeEase): string | undefined {
  return (
    Object.keys(EASE_NAMES).find((name) => jsonEqual(EASE_NAMES[name], ease)) ??
    easePresets.getValue().find((preset) => jsonEqual(preset.ease, ease))?.name
  )
}

/** How the tween from `kf` to `next` eases, for read tools. */
export function describeTween(
  kf: Keyframe,
  next: Keyframe | undefined,
): string | Ease | undefined {
  if (!next) return undefined
  if (!kf.connectedRight) return 'none (holds until the next keyframe)'
  if (kf.type === 'hold') return 'hold'
  if (kf.ease) return nameOfEase(kf.ease) ?? kf.ease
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
