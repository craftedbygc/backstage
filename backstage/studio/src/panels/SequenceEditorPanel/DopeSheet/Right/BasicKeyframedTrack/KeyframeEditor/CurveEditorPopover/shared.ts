import {isValidEase} from '@unseenco/backstage-shared/devServerProtocol'
import {
  BUILT_IN_EASES,
  easePresets,
} from '@unseenco/backstage/studio/easing/easePresets'
import type {Ease} from '@unseenco/backstage/studio/easing/easePresets'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'

/**
 * This 4-tuple defines the start control point x1,y1 and the end control point x2,y2
 * of a cubic bezier curve. It is assumed that the start of the curve is fixed at 0,0
 * and the end is fixed at 1,1. X values must be constrained to `0 <= x1 <= 1 and 0 <= x2 <= 1`.
 *
 * to get a feel for it: https://cubic-bezier.com/
 **/
export type CubicBezierHandles = [
  x1: number,
  y1: number,
  x2: number,
  y2: number,
]

/** An easing of a tween: a curve, a spring, a bounce, or a hold until its end. */
export type Easing = Ease | 'hold'

export type EasingType = 'curve' | 'spring' | 'bounce' | 'hold'

export function typeOfEasing(easing: Easing): EasingType {
  if (easing === 'hold') return 'hold'
  return Array.isArray(easing) ? 'curve' : easing.type
}

/** To 3 decimals, as in the presets. */
export function roundEasing<E extends Easing>(easing: E): E
export function roundEasing(easing: Easing): Easing {
  return Array.isArray(easing)
    ? (easing.map((v) => Number(v.toFixed(3))) as CubicBezierHandles)
    : easing
}

/**
 * An easing as the search field shows and reads it: `0.250, 0.460, 0.450, 0.940`,
 * `spring(0.5)`, `bounce(3, 0.25)` or `hold`.
 */
export function textOfEasing(easing: Easing): string {
  if (easing === 'hold') return 'hold'
  if (Array.isArray(easing)) return easing.map((v) => v.toFixed(3)).join(', ')
  return easing.type === 'spring'
    ? `spring(${easing.bounce})`
    : `bounce(${easing.count}, ${easing.height})`
}

const MAX_REASONABLE_EASING_LENGTH = 128
const DEFAULT_BOUNCE_HEIGHT = 0.25

/**
 * Reads the curves, springs and bounces that {@link textOfEasing} writes, plus CSS's
 * `cubic-bezier(…)` and Anime.js's `spring({bounce: 0.5, duration: 600})`. `null` when
 * it is something else, or not finished yet.
 */
export function easingFromText(text: string): Easing | null {
  if (text.length > MAX_REASONABLE_EASING_LENGTH) return null
  const [, name, args] =
    /^\s*([a-z-]*)\s*\(?([^()]*)\)?;?\s*$/i.exec(text) ?? []
  if (args === undefined) return null
  const numbers = args
    .replace(/^\s*\{.*\bbounce\s*:\s*([\d.]+).*\}\s*$/, '$1')
    .split(',')
    .map((v) => (v.trim() === '' ? NaN : Number(v)))

  const ease = ((): unknown => {
    switch (name.toLowerCase()) {
      case '':
      case 'cubic-bezier':
        return numbers
      case 'spring':
        return numbers.length === 1 && {type: 'spring', bounce: numbers[0]}
      case 'bounce': {
        const [count, height = DEFAULT_BOUNCE_HEIGHT, ...rest] = numbers
        return rest.length === 0 && {type: 'bounce', count, height}
      }
      default:
        return undefined
    }
  })()
  return isValidEase(ease) ? ease : null
}

export type EasingPreset = {label: string; easing: Easing}

/**
 * Studio's own presets: cubic-bezier approximations of common easing functions, springs
 * and bounces, and a hold.
 * - ref: https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function
 * - ref: [GitHub issue 28 comment "michaeltheory's suggested default easing presets"](https://github.com/theatre-js/theatre/issues/28#issuecomment-938752916)
 **/
export const EASING_PRESETS: EasingPreset[] = [
  {label: 'Quad Out', easing: [0.25, 0.46, 0.45, 0.94]},
  {label: 'Quad In Out', easing: [0.455, 0.03, 0.515, 0.955]},
  {label: 'Quad In', easing: [0.55, 0.085, 0.68, 0.53]},

  {label: 'Cubic Out', easing: [0.215, 0.61, 0.355, 1]},
  {label: 'Cubic In Out', easing: [0.645, 0.045, 0.355, 1]},
  {label: 'Cubic In', easing: [0.55, 0.055, 0.675, 0.19]},

  {label: 'Quart Out', easing: [0.165, 0.84, 0.44, 1]},
  {label: 'Quart In Out', easing: [0.77, 0, 0.175, 1]},
  {label: 'Quart In', easing: [0.895, 0.03, 0.685, 0.22]},

  {label: 'Quint Out', easing: [0.23, 1, 0.32, 1]},
  {label: 'Quint In Out', easing: [0.86, 0, 0.07, 1]},
  {label: 'Quint In', easing: [0.755, 0.05, 0.855, 0.06]},

  {label: 'Sine Out', easing: [0.39, 0.575, 0.565, 1]},
  {label: 'Sine In Out', easing: [0.445, 0.05, 0.55, 0.95]},
  {label: 'Sine In', easing: [0.47, 0, 0.745, 0.715]},

  {label: 'Expo Out', easing: [0.19, 1, 0.22, 1]},
  {label: 'Expo In Out', easing: [1, 0, 0, 1]},
  {label: 'Expo In', easing: [0.78, 0, 0.81, 0]},

  {label: 'Circ Out', easing: [0.075, 0.82, 0.165, 1]},
  {label: 'Circ In Out', easing: [0.785, 0.135, 0.15, 0.86]},
  {label: 'Circ In', easing: [0.6, 0.04, 0.98, 0.335]},

  {label: 'Back Out', easing: [0.175, 0.885, 0.32, 1.275]},
  {label: 'Back In Out', easing: [0.68, -0.55, 0.265, 1.55]},
  {label: 'Back In', easing: [0.6, -0.28, 0.735, 0.045]},

  ...Object.entries(BUILT_IN_EASES).map(([label, easing]) => ({label, easing})),

  {label: 'linear', easing: [0.5, 0.5, 0.5, 0.5]},
  {label: 'In Out', easing: [0.42, 0, 0.58, 1]},
  {label: 'Hold', easing: 'hold'},
]

/**
 * An easing's name if it is (close to) a preset, else its bezier arguments. The
 * project's own presets go first. Reactive in a prism.
 */
export function labelOfEasing(easing: CubicBezierHandles): string {
  return (
    easePresets.getValue().find(({ease}) => areEasingsSimilar(easing, ease))
      ?.name ??
    EASING_PRESETS.find((preset) => areEasingsSimilar(easing, preset.easing))
      ?.label ??
    easing.join(', ')
  )
}

/** Whether two easings are the same, up to a small difference between curves. */
export function areEasingsSimilar(a: Easing, b: Easing): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return jsonEqual(a, b)
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) < 0.02
}

/** Whether an easing stays between its start and its end, and moves. */
export function staysInRange(easing: Easing): easing is CubicBezierHandles {
  return Array.isArray(easing) && easing.every((v) => v >= 0 && v <= 1)
}
