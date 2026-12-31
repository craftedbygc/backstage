/**
 * Robust check for a valid hex value (without the "#") in a string
 *
 * @remarks
 *
 * Supports all the syntax variants of <hex-color>
 * {@link https://developer.mozilla.org/en-US/docs/Web/CSS/hex-color#syntax}:
 *
 *
 * ```javascript
 * #RGB        // The three-value syntax
 * #RGBA       // The four-value syntax
 * #RRGGBB     // The six-value syntax
 * #RRGGBBAA   // The eight-value syntax
 * ```
 */
export const validHexRegExp = /^#*([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function parseRgbaFromHex(rgba: string) {
  rgba = rgba.trim().toLowerCase()

  const match = rgba.match(validHexRegExp)

  if (!match) {
    return {
      r: 0,
      g: 0,
      b: 0,
      a: 1,
    }
  }

  const hex = _hexInEightValueSyntax(match[1])

  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
    a: parseInt(hex.slice(6, 8), 16) / 255,
  }
}

export function rgba2hex(
  rgba: Rgba,
  {
    /** Alpha is usually an optional value for most hex inputs, so if it's opaque, we can omit its value. */
    removeAlphaIfOpaque = false,
  } = {},
) {
  const alpha = ((rgba.a * 255) | (1 << 8)).toString(16).slice(1)

  const hex =
    ((rgba.r * 255) | (1 << 8)).toString(16).slice(1) +
    ((rgba.g * 255) | (1 << 8)).toString(16).slice(1) +
    ((rgba.b * 255) | (1 << 8)).toString(16).slice(1) +
    (removeAlphaIfOpaque && alpha === 'ff' ? '' : alpha)

  return `#${hex}`
}

// TODO: We should add a decorate property to the propConfig too.
// Right now, each place that has anything to do with a color is individually
// responsible for defining a toString() function on the object it returns.
export function decorateRgba(rgba: Rgba) {
  return {
    r: rgba.r,
    g: rgba.g,
    b: rgba.b,
    a: rgba.a,
    toString: rgbaToString,
  }
}

// One function for all colors, so that prop configs can be compared.
function rgbaToString(this: Rgba) {
  return rgba2hex(this, {removeAlphaIfOpaque: true})
}

// Not lodash's: the controls for visitors use this file, and have to stay small.
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

function clampRgba(rgba: Rgba) {
  return {
    r: clamp01(rgba.r),
    g: clamp01(rgba.g),
    b: clamp01(rgba.b),
    a: clamp01(rgba.a),
  }
}

export function linearSrgbToSrgb(rgba: Rgba) {
  function compress(x: number) {
    // This looks funky because sRGB uses a linear scale below 0.0031308 in
    // order to avoid an infinite slope, while trying to approximate gamma 2.2
    // as closely as possible, hence the branching and the 2.4 exponent.
    if (x >= 0.0031308) return 1.055 * x ** (1.0 / 2.4) - 0.055
    else return 12.92 * x
  }
  return clampRgba({
    r: compress(rgba.r),
    g: compress(rgba.g),
    b: compress(rgba.b),
    a: rgba.a,
  })
}

export function srgbToLinearSrgb(rgba: Rgba) {
  function expand(x: number) {
    if (x >= 0.04045) return ((x + 0.055) / (1 + 0.055)) ** 2.4
    else return x / 12.92
  }
  return {
    r: expand(rgba.r),
    g: expand(rgba.g),
    b: expand(rgba.b),
    a: rgba.a,
  }
}

export function linearSrgbToOklab(rgba: Rgba) {
  let l = 0.4122214708 * rgba.r + 0.5363325363 * rgba.g + 0.0514459929 * rgba.b
  let m = 0.2119034982 * rgba.r + 0.6806995451 * rgba.g + 0.1073969566 * rgba.b
  let s = 0.0883024619 * rgba.r + 0.2817188376 * rgba.g + 0.6299787005 * rgba.b

  let l_ = Math.cbrt(l)
  let m_ = Math.cbrt(m)
  let s_ = Math.cbrt(s)

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
    alpha: rgba.a,
  }
}

export function oklabToLinearSrgb(laba: Laba) {
  let l_ = laba.L + 0.3963377774 * laba.a + 0.2158037573 * laba.b
  let m_ = laba.L - 0.1055613458 * laba.a - 0.0638541728 * laba.b
  let s_ = laba.L - 0.0894841775 * laba.a - 1.291485548 * laba.b

  let l = l_ * l_ * l_
  let m = m_ * m_ * m_
  let s = s_ * s_ * s_

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    a: laba.alpha,
  }
}

export type Rgba = {
  r: number
  g: number
  b: number
  a: number
}

type Laba = {
  L: number
  a: number
  b: number
  alpha: number
}

/**
 * Returns a hex string in the eight-value syntax
 */
function _hexInEightValueSyntax(hex: string): string {
  switch (hex.length) {
    case 3:
      return `${hex.replace(/./g, '$&$&')}ff`
    case 4:
      return hex.replace(/./g, '$&$&')
    case 6:
      return `${hex}ff`
  }

  return hex
}

/** `#rrggbb`, ignoring alpha. */
export function rgb2hex(rgba: Rgba): string {
  return rgba2hex({...rgba, a: 1}, {removeAlphaIfOpaque: true})
}

/** Alpha as a whole percentage, 0–100. */
export function alphaToPercent(a: number): number {
  return Math.round(clamp01(a) * 100)
}

/** The dim alpha shown next to a hex (`80%`), or `null` when opaque. */
export function formatAlphaSuffix(a: number): string | null {
  const pct = alphaToPercent(a)
  return pct >= 100 ? null : `${pct}%`
}

/**
 * Parses what a user typed in a hex field. A `#rgb`/`#rrggbb` keeps
 * `currentAlpha`; `#rgba`/`#rrggbbaa` sets alpha too. Returns `null` if invalid.
 */
export function parseHexKeepingAlpha(
  input: string,
  currentAlpha: number,
): Rgba | null {
  const trimmed = input.trim()
  if (!validHexRegExp.test(trimmed)) return null
  const digits = trimmed.replace(/^#+/, '')
  const parsed = parseRgbaFromHex(trimmed)
  const hasAlpha = digits.length === 4 || digits.length === 8
  return hasAlpha ? parsed : {...parsed, a: currentAlpha}
}

/** A colour from saved JSON, with its channels moved into 0 to 1. `undefined` if it isn't one. */
export function sanitizeRgba(json: unknown): Rgba | undefined {
  const {r, g, b, a} = (json ?? {}) as Rgba
  return [r, g, b, a].every((channel) => typeof channel === 'number')
    ? decorateRgba(clampRgba({r, g, b, a}))
    : undefined
}

const oklabOfRgba = new WeakMap<Rgba, Laba>()

/** Remembers the result, because a segment of a track interpolates between the same two colors on every frame. */
function toOklab(rgba: Rgba): Laba {
  let lab = oklabOfRgba.get(rgba)
  if (!lab) {
    lab = linearSrgbToOklab(srgbToLinearSrgb(rgba))
    oklabOfRgba.set(rgba, lab)
  }
  return lab
}

/** Between two colours, in the Oklab colour space. */
export function interpolateRgba(
  left: Rgba,
  right: Rgba,
  progression: number,
): Rgba {
  const leftLab = toOklab(left)
  const rightLab = toOklab(right)

  const interpolatedLab = {
    L: (1 - progression) * leftLab.L + progression * rightLab.L,
    a: (1 - progression) * leftLab.a + progression * rightLab.a,
    b: (1 - progression) * leftLab.b + progression * rightLab.b,
    alpha: (1 - progression) * leftLab.alpha + progression * rightLab.alpha,
  }

  return decorateRgba(linearSrgbToSrgb(oklabToLinearSrgb(interpolatedLab)))
}
