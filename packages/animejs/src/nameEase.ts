import {parseCssEasing} from '@unseenco/backstage-shared/animationLibraries/cssEasing'

type Ease = (time: number) => number

/** The `eases` export of Anime.js. */
export type AnimeEases = Readonly<Record<string, unknown>>

const CUSTOM = 'custom'

/** How far a function may be off a named ease. */
const FUNCTION_TOLERANCE = 1e-6
/** `waapi.animate()` turns eases into `linear()` with 100 steps and 4 decimals. */
const CSS_TOLERANCE = 1e-3

/** Multiples of 0.01, where a `linear()` made by Anime.js has its points. */
const SAMPLE_TIMES = [
  0.02, 0.08, 0.17, 0.25, 0.33, 0.42, 0.5, 0.58, 0.67, 0.75, 0.83, 0.92, 0.98,
]
const HALF = SAMPLE_TIMES.indexOf(0.5)
const QUARTER = SAMPLE_TIMES.indexOf(0.25)

/** How Anime.js makes the four variants of an ease from its `in` version. */
const VARIANTS: Record<
  'in' | 'out' | 'inOut' | 'outIn',
  {
    curve: (easeIn: Ease) => Ease
    /** The value of the `in` version at 0.5, from samples of the variant. */
    middle: (samples: number[]) => number
  }
> = {
  in: {curve: (f) => f, middle: (s) => s[HALF]!},
  out: {curve: (f) => (t) => 1 - f(1 - t), middle: (s) => 1 - s[HALF]!},
  inOut: {
    curve: (f) => (t) => (t < 0.5 ? f(t * 2) / 2 : 1 - f(t * -2 + 2) / 2),
    middle: (s) => s[QUARTER]! * 2,
  },
  outIn: {
    curve: (f) => (t) =>
      t < 0.5 ? (1 - f(1 - t * 2)) / 2 : (f(t * 2 - 1) + 1) / 2,
    middle: (s) => 1 - s[QUARTER]! * 2,
  },
}

const DEFAULT_OVERSHOOT = 1.7
const back =
  (overshoot: number): Ease =>
  (t) =>
    (overshoot + 1) * t * t * t - overshoot * t * t

const DEFAULT_AMPLITUDE = 1
const DEFAULT_PERIOD = 0.3
const AMPLITUDES = [DEFAULT_AMPLITUDE, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5]
const PERIODS = [
  DEFAULT_PERIOD,
  ...Array.from({length: 20}, (_, i) => (i + 1) / 20),
]
/** v5 and v4 use a slightly different exponential. */
const EXPONENTIALS: Ease[] = [
  (t) => (Math.pow(2, 10 * t) - 1) / 1023,
  (t) => Math.pow(2, 10 * t - 10),
]
const elastic = (
  amplitude: number,
  period: number,
  exponential: Ease,
): Ease => {
  const frequency = (Math.PI * 2) / period
  const shift = Math.asin(1 / amplitude) / frequency
  return (t) =>
    -amplitude * exponential(t) * Math.sin((1 - t - shift) * frequency)
}

/** Takes parameters, so it is recognised by its curve instead of called. */
const isFactory = (name: string) =>
  name in VARIANTS || name.endsWith('Back') || name.endsWith('Elastic')

const show = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * Finds readable names for the eases of parsed animations. Anime.js only keeps the
 * functions, so these are compared with the curves of its own eases.
 */
export function createEaseNamer(eases: AnimeEases) {
  const plainEases = Object.entries(eases).flatMap(
    ([name, ease]): Array<[string, Ease]> =>
      typeof ease === 'function' && !isFactory(name)
        ? [[name, ease as Ease]]
        : [],
  )

  const nameCurve = (ease: Ease, tolerance: number): string | undefined => {
    const samples = SAMPLE_TIMES.map(ease)
    if (!samples.every(Number.isFinite)) return undefined
    const matches = (candidate: Ease) =>
      samples.every(
        (value, i) => Math.abs(candidate(SAMPLE_TIMES[i]!) - value) < tolerance,
      )

    if (matches((t) => t)) return 'linear'
    for (const [variant, {curve, middle}] of Object.entries(VARIANTS)) {
      const m = middle(samples)
      const power = Math.log(m) / Math.log(0.5)
      if (power > 0 && matches(curve((t) => Math.pow(t, power)))) {
        return `${variant}(${show(power)})`
      }
    }
    const plain = plainEases.find(([, candidate]) => matches(candidate))
    if (plain) return plain[0]
    for (const [variant, {curve, middle}] of Object.entries(VARIANTS)) {
      const overshoot = 1 - 8 * middle(samples)
      if (overshoot > 0 && matches(curve(back(overshoot)))) {
        return Math.abs(overshoot - DEFAULT_OVERSHOOT) < tolerance * 10
          ? `${variant}Back`
          : `${variant}Back(${show(overshoot)})`
      }
    }
    for (const [variant, {curve}] of Object.entries(VARIANTS)) {
      for (const amplitude of AMPLITUDES) {
        for (const period of PERIODS) {
          for (const exponential of EXPONENTIALS) {
            if (!matches(curve(elastic(amplitude, period, exponential)))) {
              continue
            }
            return amplitude === DEFAULT_AMPLITUDE && period === DEFAULT_PERIOD
              ? `${variant}Elastic`
              : `${variant}Elastic(${show(amplitude)}, ${show(period)})`
          }
        }
      }
    }
    const lastStep = Math.round(1 / (1 - ease(1 - 1e-6)))
    if (
      lastStep < 1000 &&
      matches((t) => Math.floor(t * lastStep) * (1 / lastStep))
    ) {
      return `steps(${lastStep})`
    }
    const firstStep = Math.round(1 / ease(1e-6))
    if (
      firstStep > 0 &&
      firstStep < 1000 &&
      matches((t) => Math.ceil(t * firstStep) * (1 / firstStep))
    ) {
      return `steps(${firstStep}, true)`
    }
    return undefined
  }

  const readFunction = (ease: Ease): string => {
    const known = plainEases.find(([, candidate]) => candidate === ease)
    if (known) return known[0]
    // A spring runs its `onComplete` when it is asked for a late value, so it must
    // not be compared. Its code reads a field that no other ease has.
    if (/\bsolverDuration\b/.test(Function.prototype.toString.call(ease))) {
      return 'spring'
    }
    try {
      return nameCurve(ease, FUNCTION_TOLERANCE) ?? CUSTOM
    } catch {
      return CUSTOM
    }
  }

  const byFunction = new WeakMap<Ease, string>()
  const byCss = new Map<string, string>()

  return {
    /** For the `_ease` of a tween, a function. */
    ofFunction(ease: unknown): string {
      if (typeof ease !== 'function') return 'linear'
      const f = ease as Ease
      const name = byFunction.get(f) ?? readFunction(f)
      byFunction.set(f, name)
      return name
    },
    /** For the easing of a native animation. */
    ofCss(easing: string): string {
      if (!easing.startsWith('linear(')) return easing
      let name = byCss.get(easing)
      if (name === undefined) {
        const curve = parseCssEasing(easing)
        name = (curve && nameCurve(curve, CSS_TOLERANCE)) ?? CUSTOM
        byCss.set(easing, name)
      }
      return name
    },
  }
}
