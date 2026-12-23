import {types} from '@unseenco/backstage'
import {Color} from 'three'

type BackstageRgba = {r: number; g: number; b: number; a: number}

const tempColor = new Color()

type TrackedColor = {
  /** The rgba Backstage was given as the default (clamped to 0–1). */
  defaultRgba: BackstageRgba
  /** The exact linear channels the colour had when it was registered. */
  original: {r: number; g: number; b: number}
  /** What the rgba is multiplied by: 1, except for a colour that started as HDR. */
  defaultIntensity: number
  /** The last values set from Backstage. */
  rgba: BackstageRgba
  intensity: number
}

/**
 * Backstage rgba is 8-bit sRGB in 0–1, so registering a colour would round it.
 * While a prop still equals its default the original channels are written back
 * instead.
 */
const trackedColors = new WeakMap<object, TrackedColor>()

/** Match 8-bit sRGB channels so Backstage's rgba hex display (truncates) stays accurate. */
function quantizeSrgbChannel(value: number): number {
  return Math.round(value * 255) / 255
}

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1)

const isSameRgb = (a: BackstageRgba, b: BackstageRgba) =>
  a.r === b.r && a.g === b.g && a.b === b.b

function trackColor(color: Color, intensity: number): BackstageRgba {
  tempColor
    .copy(color)
    .multiplyScalar(1 / intensity)
    .convertLinearToSRGB()
  const rgba = {
    r: quantizeSrgbChannel(tempColor.r),
    g: quantizeSrgbChannel(tempColor.g),
    b: quantizeSrgbChannel(tempColor.b),
    a: 1,
  }
  const defaultRgba = {
    r: clamp01(rgba.r),
    g: clamp01(rgba.g),
    b: clamp01(rgba.b),
    a: 1,
  }
  trackedColors.set(color, {
    defaultRgba,
    original: {r: color.r, g: color.g, b: color.b},
    defaultIntensity: intensity,
    rgba: defaultRgba,
    intensity,
  })
  return rgba
}

export function colorToBackstageRgba(color: Color): BackstageRgba {
  return trackColor(color, 1)
}

function writeColor(color: Color, tracked: TrackedColor): void {
  if (isSameRgb(tracked.rgba, tracked.defaultRgba)) {
    const {r, g, b} = tracked.original
    if (tracked.intensity === tracked.defaultIntensity) {
      color.r = r
      color.g = g
      color.b = b
      return
    }
    tempColor.setRGB(r, g, b).multiplyScalar(1 / tracked.defaultIntensity)
  } else {
    tempColor
      .setRGB(tracked.rgba.r, tracked.rgba.g, tracked.rgba.b)
      .convertSRGBToLinear()
  }
  color.copy(tempColor).multiplyScalar(tracked.intensity)
}

function getTracked(color: Color): TrackedColor {
  const tracked = trackedColors.get(color)
  if (tracked) return tracked
  // A colour the app put there after registering, so it has no original.
  const black = {r: 0, g: 0, b: 0}
  return {
    defaultRgba: {...black, r: NaN, a: 1},
    original: black,
    defaultIntensity: 1,
    rgba: {...black, a: 1},
    intensity: 1,
  }
}

export function applyBackstageRgbaToColor(
  color: Color,
  rgba: BackstageRgba,
): void {
  const tracked = getTracked(color)
  tracked.rgba = rgba
  writeColor(color, tracked)
}

// --- Colours above 1 -------------------------------------------------------

const HDR_INTENSITY_SUFFIX = 'HdrIntensity'

/**
 * Prop configs of a colour. A colour that starts above 1 (HDR: glows that feed
 * bloom) gets an intensity beside it, under `<key>HdrIntensity`, because
 * Backstage colours stop at 1.
 */
export function buildColorProps(
  key: string,
  color: Color,
): Record<string, unknown> {
  const peak = Math.max(color.r, color.g, color.b)
  const isHdr = Number.isFinite(peak) && peak > 1
  const rgba = trackColor(color, isHdr ? peak : 1)
  const props: Record<string, unknown> = {
    [key]: types.rgba(rgba, {label: key}),
  }
  if (isHdr) {
    props[key + HDR_INTENSITY_SUFFIX] = types.number(peak, {
      label: `${key} HDR intensity`,
      range: [0, Infinity],
      nudgeMultiplier: 0.01,
    })
  }
  return props
}

/** The colour's key when `key` is the HDR intensity beside it. */
export function colorKeyOfHdrIntensity(key: string): string | undefined {
  return key.endsWith(HDR_INTENSITY_SUFFIX)
    ? key.slice(0, -HDR_INTENSITY_SUFFIX.length)
    : undefined
}

export function applyHdrIntensity(color: Color, intensity: number): void {
  const tracked = trackedColors.get(color)
  if (!tracked) return
  tracked.intensity = intensity
  writeColor(color, tracked)
}
