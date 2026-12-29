/**
 * Studio themes: a few plain values that become the knobs in `tokens.ts`. The
 * values, and what each accepts, are in `devServerProtocol.ts`, because the
 * dev server reads them from the config file too.
 */
import {pickBy} from 'lodash-es'
import {Atom} from '@unseenco/backstage/dataverse'
import type {
  StudioTheme,
  StudioThemeColors,
} from '@unseenco/backstage-shared/devServerProtocol'
import {
  contrastRatio,
  deriveStudioTokens,
  hexOf,
  parseHex,
  setStudioThemeKnobs,
  studioLightTokenDefaults,
  studioTokenDefaults,
} from './tokens'
import type {
  Rgb,
  StudioColorScheme,
  StudioTokenKnobs,
  StudioTokens,
} from './tokens'

const defaultTrackRowHeight = parseFloat(
  deriveStudioTokens()['--studio-track-row'],
)

/** A row in the sequencer, in px: `--studio-track-row`, for laying them out. */
export const trackRowHeight = new Atom<number>(defaultTrackRowHeight)

export function applyStudioTheme(theme: StudioTheme): void {
  const dark = studioThemeKnobs(theme, 'dark')
  setStudioThemeKnobs({dark, light: studioThemeKnobs(theme, 'light')})
  // Sizes are the same in both modes.
  const height = parseFloat(deriveStudioTokens(dark)['--studio-track-row'])
  if (height !== trackRowHeight.get()) trackRowHeight.set(height)
}

/** The colours a theme has in one colour mode. */
function colorsIn(
  theme: StudioTheme,
  scheme: StudioColorScheme,
): StudioThemeColors {
  return {...theme, ...theme[scheme]}
}

/** The accent a theme sets for a colour mode, if it does. */
export const themeAccent = (theme: StudioTheme, scheme: StudioColorScheme) =>
  colorsIn(theme, scheme).accent

/** The only colour mode a theme is made for, if it isn't made for both. */
export function themeColorScheme(
  theme: StudioTheme,
): StudioColorScheme | undefined {
  if (theme.dark && !theme.light) return 'dark'
  if (theme.light && !theme.dark) return 'light'
  return undefined
}

/** Backgrounds that keep their distance from the panel when only it is set. */
const surfaces = [
  ['tray', 'trayBg'],
  ['control', 'controlBg'],
  ['field', 'fieldBg'],
  ['popover', 'popoverBg'],
] as const

/** The knobs a theme sets in one colour mode. */
export function studioThemeKnobs(
  theme: StudioTheme,
  scheme: StudioColorScheme,
): Partial<StudioTokenKnobs> {
  const defaults =
    scheme === 'light' ? studioLightTokenDefaults : studioTokenDefaults
  const colors = colorsIn(theme, scheme)
  const knobs: Partial<StudioTokenKnobs> = {
    action: colors.accent,
    selection: colors.accent,
    keyframe: colors.keyframe ?? colors.accent,
    unsaved: colors.unsaved,
    danger: colors.danger,
    ok: colors.success,
    panelBg: colors.panel,
    uiFont: theme.uiFont,
    monoFont: theme.monoFont,
    durationScale: theme.durationScale,
  }

  const panel = colors.panel && parseHex(colors.panel)
  const defaultPanel = parseHex(defaults.panelBg)!
  for (const [name, knob] of surfaces) {
    const usual = parseHex(defaults[knob])!
    knobs[knob] =
      colors[name] ??
      (panel
        ? hexOf(
            panel.map((c, i) =>
              Math.min(255, Math.max(0, c + usual[i] - defaultPanel[i])),
            ) as Rgb,
          )
        : undefined)
  }

  const {radius, textSize, rowHeight, controlHeight} = theme
  if (radius !== undefined) {
    knobs.controlRadius = radius
    knobs.paneRadius = Math.round(radius * 1.5)
    knobs.popoverRadius = Math.round(radius * 1.25)
  }
  if (textSize !== undefined) {
    knobs.textSize = textSize
    knobs.lineHeight = Math.round((textSize * 4) / 3)
  }
  if (rowHeight !== undefined || controlHeight !== undefined) {
    const row = rowHeight ?? defaults.rowHeight
    knobs.rowHeight = row
    knobs.controlHeight = Math.min(controlHeight ?? row - 4, row)
  }

  // So that spreading them never hides a value with `undefined`.
  return pickBy(knobs, (value) => value !== undefined)
}

/** A token's colour over an opaque one. */
function flatten(value: string, under: Rgb): Rgb {
  const hex = parseHex(value)
  if (hex) return hex
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number)
  return [r, g, b].map((c, i) => c * a + under[i] * (1 - a)) as Rgb
}

/**
 * What has to be readable: a token on others, each over the last, by the theme
 * value that decides it. 4.5 for text and 3 for marks (WCAG AA).
 */
const pairs: Array<[what: string, min: number, on: string[], token: string]> = [
  ['Small text on `tray`', 4.5, ['bg'], 'text-3'],
  ['Small text on `panel`', 4.5, ['panel'], 'text-3'],
  ['Small text on `control`', 4.5, ['chip'], 'text-3'],
  ['Small text on `field`', 4.5, ['field'], 'text-3'],
  ['Small text on `popover`', 4.5, ['pop'], 'text-3'],
  ['Text on an `accent` button', 4.5, ['act'], 'act-ink'],
  ['`accent` on `panel`', 3, ['panel'], 'accent'],
  ['`keyframe` on `panel`', 3, ['panel'], 'kf'],
  ['`unsaved` on `panel`', 3, ['panel'], 'unsaved'],
  ['`danger` text on `popover`', 4.5, ['pop'], 'danger'],
  ['`danger` text on `panel`', 4.5, ['panel', 'danger-soft'], 'danger'],
  ['`success` text on `panel`', 4.5, ['panel', 'ok-soft'], 'ok'],
]

/** What can't be read in a theme, a sentence each, with the numbers. */
export function themeContrastProblems(theme: StudioTheme): string[] {
  const only = themeColorScheme(theme)
  const problems: string[] = []
  for (const scheme of ['dark', 'light'] as const) {
    if (only && only !== scheme) continue
    const tokens = deriveStudioTokens({
      scheme,
      ...studioThemeKnobs(theme, scheme),
    })
    const colour = (name: string, under: Rgb) =>
      flatten(tokens[`--studio-${name}` as keyof StudioTokens], under)
    for (const [what, min, on, token] of pairs) {
      const bg = on.reduce<Rgb>((under, name) => colour(name, under), [0, 0, 0])
      const ratio = contrastRatio(colour(token, bg), bg)
      if (ratio >= min) continue
      // Rounded down, so that it never reads as the minimum.
      const shown = Math.floor(ratio * 10) / 10
      problems.push(`${what} is ${shown}:1 in ${scheme} mode, not ${min}:1.`)
    }
  }
  return problems
}
