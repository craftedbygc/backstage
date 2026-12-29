/**
 * Studio design tokens (direction C · Tray).
 *
 * Source of truth for Studio's design system. Ported from the signed-off
 * canvas (see `planning/studio-ui-refresh.md`; the `studioDerive()` rule is
 * in the Tray-Tokens board). Every token is emitted as a `--studio-*` custom
 * property on the shadow root's `:host`, so a canvas name `--panel` is
 * `--studio-panel` here.
 *
 * A handful of knobs (colour roles, backgrounds, opacities, radii, type,
 * density, layout, motion) drive every token. Colour roles derive their ink,
 * text, soft and line colours from one hex each; `studio.initialize({accentHex})`
 * sets the action, selection and keyframe roles together.
 *
 * There are two sets of knobs, one per colour scheme: dark (C · Tray) and
 * light. What a scheme needs beyond its knobs (which way surfaces lift, shadows,
 * curve colours) is in `schemes`. A theme supplies its own knobs over them
 * (`theme.ts`).
 *
 * {@link refreshStudioTokenSheet} registers them for every Studio root.
 */

import {
  getStudioScale,
  storeStudioScale,
} from '@unseenco/backstage/studio/styles/studioScale'
import {storeColorSchemeSetting} from '@unseenco/backstage/studio/styles/studioColorScheme'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import {registerStudioStyles} from '@unseenco/backstage/studio/styles/styleRegistry'

export type StudioColorScheme = 'dark' | 'light'

/** The user's choice: a scheme, or whatever the system is set to. */
export type StudioColorSchemeSetting = StudioColorScheme | 'system'

export type StudioTokenKnobs = {
  /** Picks the defaults for the other knobs, and how colours derive from them. */
  scheme: StudioColorScheme

  /** Publish, Play, primary buttons, status dot. */
  action: string
  /** Selected object, playhead, focus, active toggles. */
  selection: string
  /** Keyframes, curves, focus range, value fills. */
  keyframe: string
  /** Changed from saved. */
  unsaved: string
  danger: string
  ok: string
  /** Version sides in Versions and the merge dialog. */
  sideRemote: string
  sideLocal: string
  sidePublished: string

  trayBg: string
  panelBg: string
  /** Hover and selected states are lifted from this. */
  controlBg: string
  fieldBg: string
  popoverBg: string
  viewportBg: string

  /** Opacities of the scheme's ink: white on dark, near-black on light. */
  textPrimary: number
  textSecondary: number
  textTertiary: number
  textDisabled: number
  line: number
  hover: number
  edge: number
  edgeStrong: number

  paneRadius: number
  controlRadius: number
  popoverRadius: number

  /** A font family name, or `'System UI'`. */
  uiFont: string
  /** A font family name, or `'System mono'`. */
  monoFont: string
  textSize: number
  lineHeight: number

  /** Details rows; outline rows are 4px shorter and tracks 6px shorter. */
  rowHeight: number
  rowGap: number
  controlHeight: number
  toolbarHeight: number
  paneGap: number
  outlineWidth: number
  detailsWidth: number
  sequencerHeight: number

  /** Scales the 140 / 180 / 240ms durations. */
  durationScale: number
}

/** C · Tray's values, as signed off on 2026-12-19. */
export const studioTokenDefaults: Readonly<StudioTokenKnobs> = Object.freeze({
  scheme: 'dark',

  action: '#eaddcd',
  selection: '#eaddcd',
  keyframe: '#eaddcd',
  unsaved: '#f5d36b',
  danger: '#ff8f86',
  ok: '#9fd3a6',
  sideRemote: '#e8846f',
  sideLocal: '#6fc3e8',
  sidePublished: '#868688',

  trayBg: '#09090a',
  panelBg: '#161618',
  controlBg: '#1f1f22',
  fieldBg: '#101012',
  popoverBg: '#1d1d20',
  viewportBg: '#000000',

  textPrimary: 0.93,
  textSecondary: 0.63,
  textTertiary: 0.47,
  textDisabled: 0.28,
  line: 0.09,
  hover: 0.055,
  edge: 0.075,
  edgeStrong: 0.28,

  paneRadius: 12,
  controlRadius: 8,
  popoverRadius: 10,

  uiFont: 'Geist',
  monoFont: 'Geist Mono',
  textSize: 12,
  lineHeight: 16,

  rowHeight: 32,
  rowGap: 4,
  controlHeight: 28,
  toolbarHeight: 40,
  paneGap: 6,
  outlineWidth: 248,
  detailsWidth: 344,
  sequencerHeight: 300,

  durationScale: 1,
})

/** The light scheme: white cards on a grey tray, with the cream as an umber. */
export const studioLightTokenDefaults: Readonly<StudioTokenKnobs> =
  Object.freeze({
    ...studioTokenDefaults,
    scheme: 'light',

    action: '#6b533a',
    selection: '#6b533a',
    keyframe: '#6b533a',
    unsaved: '#8a5e00',
    danger: '#a3231e',
    ok: '#1c713a',
    sideRemote: '#b04329',
    sideLocal: '#146a91',
    sidePublished: '#626268',

    trayBg: '#e2e2e6',
    panelBg: '#ffffff',
    controlBg: '#f1f1f3',
    fieldBg: '#ececef',
    popoverBg: '#ffffff',
    viewportBg: '#ffffff',

    textPrimary: 0.94,
    textSecondary: 0.78,
    textTertiary: 0.67,
    textDisabled: 0.38,
    line: 0.12,
    hover: 0.05,
    edge: 0.9,
    edgeStrong: 0.2,
  })

const defaultsOf = (scheme: StudioColorScheme) =>
  scheme === 'light' ? studioLightTokenDefaults : studioTokenDefaults

/** `--studio-<name>` → value. */
export type StudioTokens = Record<`--studio-${string}`, string>

export type Rgb = [number, number, number]

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

export function parseHex(value: string): Rgb | undefined {
  const m = HEX_RE.exec(String(value).trim())
  if (!m) return undefined
  let x = m[1]
  if (x.length === 3) x = x[0] + x[0] + x[1] + x[1] + x[2] + x[2]
  return [
    parseInt(x.slice(0, 2), 16),
    parseInt(x.slice(2, 4), 16),
    parseInt(x.slice(4, 6), 16),
  ]
}

export const hexOf = (c: Rgb) =>
  '#' + c.map((u) => ('0' + u.toString(16)).slice(-2)).join('')

/** Rounds to 3 decimals and clamps at 0, like the canvas. */
const f3 = (x: number) => String(Math.round(Math.max(0, x) * 1000) / 1000)

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]

const mix = (c: Rgb, to: Rgb, t: number) =>
  c.map((u, i) => Math.round(u + (to[i] - u) * t)) as Rgb

const rgb = (c: Rgb) => `rgb(${c.join(',')})`

/**
 * What a colour scheme needs beyond its knobs. `ink` is what text, lines and
 * hover states are drawn in, at the knobs' opacities.
 */
const schemes: Record<
  StudioColorScheme,
  {
    ink: Rgb
    /** The strongest ink, for mixing a colour towards the text. */
    contrast: string
    /** Fixed token values. */
    tokens: Record<string, string>
  }
> = {
  dark: {
    ink: WHITE,
    contrast: '#ffffff',
    tokens: {
      'kf-sel': '#ffffff',
      'kf-sel-span': 'rgba(255,255,255,.5)',
      'line-strong': 'rgba(255,255,255,.18)',
      'chip-ring': 'inset 0 1px 0 rgba(255,255,255,.035)',
      'chip-ring-hover': 'inset 0 0 0 1px rgba(255,255,255,.11)',
      'chip-shadow': '0 4px 12px rgba(0,0,0,.35)',
      'pop-shadow': '0 18px 44px rgba(0,0,0,.6),0 2px 8px rgba(0,0,0,.4)',
      // Floating surfaces only (panes, toolbar capsules): one soft layer.
      'pane-shadow': '0 4px 8px rgb(0 0 0 / 24%)',
      'float-shadow': '0 24px 60px rgba(0,0,0,.55),0 2px 10px rgba(0,0,0,.35)',
      backdrop: 'rgba(0,0,0,.5)',
      tip: '#f4f4f5',
      'tip-line': 'rgba(0,0,0,.2)',
      'tip-shadow': '0 6px 18px rgba(0,0,0,.4)',
      'on-accent-line': 'rgba(0,0,0,.18)',
      grid: 'rgba(255,255,255,.04)',
      'grid-row': 'rgba(255,255,255,.05)',
      'track-bg': 'rgba(255,255,255,.03)',
      'past-end': 'rgba(0,0,0,.3)',
      'curve-a': '#e8846f',
      'curve-b': '#6fc3e8',
      'curve-c': '#8fcf7e',
      'curve-d': '#c597e8',
      'curve-e': '#e8c46f',
      'curve-f': '#e86fa4',
      checker:
        'linear-gradient(45deg,#555 25%,transparent 25%,transparent 75%,#555 75%),linear-gradient(45deg,#555 25%,#888 25%,#888 75%,#555 75%)',
    },
  },
  light: {
    ink: [23, 23, 26],
    contrast: '#000000',
    tokens: {
      'kf-sel': '#17171a',
      'kf-sel-span': 'rgba(23,23,26,.6)',
      'line-strong': 'rgba(23,23,26,.24)',
      'chip-ring': 'inset 0 0 0 1px rgba(23,23,26,.05)',
      'chip-ring-hover': 'inset 0 0 0 1px rgba(23,23,26,.16)',
      'chip-shadow': '0 4px 12px rgba(23,23,26,.16)',
      'pop-shadow': '0 18px 44px rgba(23,23,26,.2),0 2px 8px rgba(23,23,26,.1)',
      // With a hairline, so white panes stand out from a white page.
      'pane-shadow':
        '0 0 0 1px rgba(23,23,26,.08),0 4px 12px rgba(23,23,26,.12)',
      'float-shadow':
        '0 24px 60px rgba(23,23,26,.22),0 2px 10px rgba(23,23,26,.12)',
      backdrop: 'rgba(23,23,26,.32)',
      tip: '#26262a',
      'tip-line': 'rgba(255,255,255,.28)',
      'tip-shadow': '0 6px 18px rgba(23,23,26,.24)',
      'on-accent-line': 'rgba(255,255,255,.35)',
      grid: 'rgba(23,23,26,.09)',
      'grid-row': 'rgba(23,23,26,.07)',
      'track-bg': 'rgba(23,23,26,.03)',
      'past-end': 'rgba(23,23,26,.08)',
      'curve-a': '#c64f36',
      'curve-b': '#1b7fae',
      'curve-c': '#3f8a2c',
      'curve-d': '#8a50bb',
      'curve-e': '#97700f',
      'curve-f': '#c23a74',
      checker:
        'linear-gradient(45deg,#c4c4c8 25%,transparent 25%,transparent 75%,#c4c4c8 75%),linear-gradient(45deg,#c4c4c8 25%,#fff 25%,#fff 75%,#c4c4c8 75%)',
    },
  },
}

function relativeLuminance([r, g, b]: Rgb) {
  const lin = (u: number) => {
    u = u / 255
    return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast between two opaque colours, 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb) {
  const [low, high] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => x - y,
  )
  return (high + 0.05) / (low + 0.05)
}

/** `c`, darkened until it can be read as text on `bg` (WCAG AA). */
function readableOn(c: Rgb, bg: Rgb): Rgb {
  let out = c
  for (let t = 0.04; contrastRatio(out, bg) < 4.5 && t <= 1; t += 0.04) {
    out = mix(c, BLACK, t)
  }
  return out
}

/**
 * A colour role derived from one hex:
 * - `ink`: text on a fill of the role, dark or white, whichever reads better
 * - `text`: the role as text on panels (towards white on dark, black on light)
 * - `alpha(x)`: the role at an opacity (soft fills ≈ .13, lines .55, rings .75)
 *
 * On light, a pale role would vanish against the panels. With `panel`, the role
 * is darkened until it reads on that colour.
 */
export function deriveStudioRole(
  hex: string,
  scheme: StudioColorScheme = 'dark',
  panel?: string,
) {
  const given = parseHex(hex)
  if (!given) throw new Error(`Not a hex colour: ${hex}`)
  const onLight = scheme === 'light'
  const c =
    onLight && panel ? readableOn(given, parseHex(panel) ?? WHITE) : given
  const [r, g, b] = c
  const darkInk = mix(c, BLACK, 0.86)
  const takesDarkInk = contrastRatio(c, darkInk) > contrastRatio(c, WHITE)
  return {
    base: hexOf(c),
    ink: takesDarkInk ? rgb(darkInk) : '#ffffff',
    text: rgb(onLight ? mix(c, BLACK, 0.2) : mix(c, WHITE, 0.5)),
    alpha: (x: number) => `rgba(${r},${g},${b},${x})`,
  }
}

const colourKnobs = [
  'action',
  'selection',
  'keyframe',
  'unsaved',
  'danger',
  'ok',
  'sideRemote',
  'sideLocal',
  'sidePublished',
  'trayBg',
  'panelBg',
  'controlBg',
  'fieldBg',
  'popoverBg',
  'viewportBg',
] as const

/** Knobs with defaults filled in; bad colours and numbers fall back to the defaults. */
function resolveKnobs(overrides: Partial<StudioTokenKnobs>): StudioTokenKnobs {
  const defaults = defaultsOf(overrides.scheme === 'light' ? 'light' : 'dark')
  const k: StudioTokenKnobs = {...defaults}
  for (const [key, value] of Object.entries(overrides) as Array<
    [keyof StudioTokenKnobs, unknown]
  >) {
    if (key === 'scheme') continue
    if (value === undefined || value === null || value === '') continue
    const def = defaults[key]
    if ((colourKnobs as readonly string[]).includes(key)) {
      if (parseHex(String(value))) (k as any)[key] = String(value)
    } else if (typeof def === 'number') {
      const n = Number(value)
      if (Number.isFinite(n)) (k as any)[key] = n
    } else {
      ;(k as any)[key] = String(value)
    }
  }
  return k
}

/**
 * Every Studio token, derived from the knobs. Names match the canvas
 * (`--panel` → `--studio-panel`).
 */
export function deriveStudioTokens(
  overrides: Partial<StudioTokenKnobs> = {},
): StudioTokens {
  const k = resolveKnobs(overrides)
  const onLight = k.scheme === 'light'
  const scheme = schemes[k.scheme]
  const s: Record<string, string> = {...scheme.tokens}
  const role = (hex: string) => deriveStudioRole(hex, k.scheme, k.panelBg)
  const ink = (alpha: number) => `rgba(${scheme.ink.join(',')},${f3(alpha)})`

  // colour roles
  const act = deriveStudioRole(k.action, k.scheme)
  const sel = role(k.selection)
  const key = role(k.keyframe)
  s['act'] = act.base
  s['act-ink'] = act.ink
  s['accent'] = sel.base
  s['accent-ink'] = sel.ink
  s['accent-text'] = sel.text
  s['accent-soft'] = sel.alpha(0.13)
  s['accent-line'] = sel.alpha(0.55)
  s['accent-ring'] = sel.alpha(0.75)
  s['playhead'] = sel.base
  s['playhead-ink'] = sel.ink
  s['kf'] = key.base
  s['kf-agg'] = key.alpha(0.75)
  s['kf-span'] = key.alpha(0.3)
  s['key-soft'] = key.alpha(0.14)
  s['key-line'] = key.alpha(0.55)
  s['fill'] = key.alpha(0.14)
  s['kf-sel-ring'] = key.alpha(0.75)

  // backgrounds; hover and selected states come from the control background
  const ctl = parseHex(k.controlBg)!
  s['bg'] = hexOf(parseHex(k.trayBg)!)
  s['panel'] = hexOf(parseHex(k.panelBg)!)
  // The panel's channels (0-255), for flattening translucent ink (see ICON_INK_RULE)
  const panelRgb = parseHex(k.panelBg)!
  s['panel-r'] = String(panelRgb[0])
  s['panel-g'] = String(panelRgb[1])
  s['panel-b'] = String(panelRgb[2])
  s['chip'] = hexOf(ctl)
  s['chip-hover'] = rgb(onLight ? mix(ctl, BLACK, 0.04) : mix(ctl, WHITE, 0.03))
  s['chip-press'] = rgb(onLight ? mix(ctl, BLACK, 0.08) : mix(ctl, WHITE, 0.06))
  // The raised option of a segmented control: a white one on light.
  s['seg-on'] = onLight ? s['panel'] : s['chip-press']
  s['field'] = hexOf(parseHex(k.fieldBg)!)
  s['seg-bg'] = hexOf(parseHex(k.fieldBg)!)
  s['pop'] = hexOf(parseHex(k.popoverBg)!)
  s['vp-bg'] = hexOf(parseHex(k.viewportBg)!)

  // text
  s['contrast'] = scheme.contrast
  s['text'] = ink(k.textPrimary)
  s['text-2'] = ink(k.textSecondary)
  s['text-3'] = ink(k.textTertiary)
  s['text-4'] = ink(k.textDisabled)

  // lines, edges, overlays
  s['line'] = ink(k.line)
  s['line-soft'] = ink(k.line - 0.03)
  s['field-line'] = ink(k.line - 0.01)
  s['field-line-hover'] = ink(k.line + 0.05)
  s['hover'] = ink(k.hover)
  s['press'] = ink(k.hover + 0.025)
  s['edge'] = `inset 0 1px 0 rgba(255,255,255,${f3(k.edge)})`
  s['edge-strong'] = `inset 0 1px 0 rgba(255,255,255,${f3(k.edgeStrong)})`
  s['pop-line'] = ink(k.line + 0.01)
  s['menu-hl'] = ink(k.hover + 0.015)
  s['tip-ink'] = onLight ? '#ffffff' : s['bg']

  // status
  const unsaved = role(k.unsaved)
  const danger = role(k.danger)
  const ok = role(k.ok)
  s['unsaved'] = unsaved.base
  s['unsaved-soft'] = unsaved.alpha(0.13)
  s['danger'] = danger.base
  s['danger-soft'] = danger.alpha(0.13)
  s['danger-line'] = danger.alpha(0.6)
  s['ok'] = ok.base
  s['ok-soft'] = ok.alpha(0.13)

  // version sides
  s['side-remote'] = role(k.sideRemote).base
  s['side-local'] = role(k.sideLocal).base
  s['side-published'] = role(k.sidePublished).base

  // over the page or a colour, so the same on dark and light
  s['page-hl'] = 'rgba(0,180,255,.95)'
  s['page-hl-line'] = 'rgba(0,180,255,.5)'
  s['page-hl-soft'] = 'rgba(0,180,255,.1)'
  s['page-hl-shadow'] = '0 0 6px rgba(0,0,0,.85)'
  s['handle-ring'] = '0 0 0 2px #fff,0 0 0 3px rgba(0,0,0,.4)'
  s['cp-sv-bg'] =
    'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent)'
  s['cp-hue-bg'] = 'linear-gradient(to right,red,#ff0,lime,cyan,blue,#f0f,red)'

  // corner radius
  s['pane-r'] = `${k.paneRadius}px`
  s['cap-r'] = `${k.paneRadius}px`
  s['radius'] = `${k.controlRadius}px`
  s['r-sm'] = `${Math.max(k.controlRadius - 1, 0)}px`
  s['r-xs'] = `${Math.round(k.controlRadius * 0.5)}px`
  s['r-menu'] = `${k.popoverRadius}px`

  // type
  s['font'] =
    k.uiFont === 'System UI'
      ? "system-ui,-apple-system,'Segoe UI',sans-serif"
      : `"${k.uiFont}",system-ui,sans-serif`
  s['mono'] =
    k.monoFont === 'System mono'
      ? 'ui-monospace,SFMono-Regular,Consolas,monospace'
      : `"${k.monoFont}",ui-monospace,Consolas,monospace`
  s['fs'] = `${k.textSize}px`
  s['fs-sm'] = `${k.textSize - 1}px`
  s['fs-mono'] = `${k.textSize - 0.5}px`
  s['lh'] = `${k.lineHeight}px`

  // density
  s['row'] = `${k.rowHeight}px`
  s['row-gap'] = `${k.rowGap}px`
  s['tree-row'] = `${Math.max(k.rowHeight - 4, 18)}px`
  s['track-row'] = `${Math.max(k.rowHeight - 6, 16)}px`
  s['ctl'] = `${k.controlHeight}px`
  s['cap-ctl'] = `${k.controlHeight}px`

  // layout
  s['gap'] = `${k.paneGap}px`
  s['tb-h'] = `${k.toolbarHeight}px`
  s['outline-w'] = `${k.outlineWidth}px`
  s['details-w'] = `${k.detailsWidth}px`
  s['sq-h'] = `${k.sequencerHeight}px`

  // motion: two durations for state changes, one for layout; one curve
  s['t-fast'] = `${Math.round(140 * k.durationScale)}ms`
  s['t-med'] = `${Math.round(180 * k.durationScale)}ms`
  s['t-slow'] = `${Math.round(240 * k.durationScale)}ms`
  s['ease'] = 'cubic-bezier(.2,.8,.2,1)'
  // where a popup enters from and leaves to (menus, popovers, tooltips, toasts)
  s['rise'] = 'translateY(-4px) scale(.98)'
  s['spin'] = '0.8s'

  const out: StudioTokens = {}
  for (const [name, value] of Object.entries(s)) out[`--studio-${name}`] = value
  return out
}

/**
 * The overrides for `prefers-reduced-motion: reduce`: nothing moves (popups
 * only fade), and every duration is capped at 100ms.
 */
export function studioReducedMotionTokens(tokens: StudioTokens): StudioTokens {
  const cap = (name: `--studio-${string}`) =>
    `${Math.min(parseFloat(tokens[name] ?? '0') || 0, 100)}ms`
  return {
    '--studio-t-fast': cap('--studio-t-fast'),
    '--studio-t-med': cap('--studio-t-med'),
    '--studio-t-slow': cap('--studio-t-slow'),
    '--studio-rise': 'none',
    '--studio-spin': '2.4s',
  }
}

/** Declarations (`--studio-x: y;`) for a rule body. */
export function studioTokensToCss(tokens: StudioTokens): string {
  return Object.entries(tokens)
    .map(([name, value]) => `${name}:${value};`)
    .join('')
}

/**
 * The default `accentHex`. With it, the tokens keep C · Tray's own colour
 * roles; any other hex drives the action, selection and keyframe roles.
 */
export const studioAccentHex = '#617a8d'

const ACCENT_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

let currentStudioAccentHex = studioAccentHex
let motionReduced = false
let colorScheme: StudioColorSchemeSetting = 'system'

type ThemeKnobs = Record<StudioColorScheme, Partial<StudioTokenKnobs>>
let themeKnobs: ThemeKnobs = {dark: {}, light: {}}

export function getStudioAccentHex(): string {
  return currentStudioAccentHex
}

/**
 * Set the hex Studio's accent derives from, and re-theme every Studio root.
 * Called from `studio.initialize({accentHex})`.
 */
export function setStudioAccentHex(hex: unknown): void {
  if (typeof hex !== 'string' || !ACCENT_HEX_RE.test(hex)) {
    throw new Error(
      `studio.initialize({accentHex}) must be a CSS hex color such as '#617a8d'. ${userReadableTypeOfValue(
        hex,
      )} given.`,
    )
  }
  currentStudioAccentHex = hex
  refreshStudioTokenSheet()
}

/** Scale Studio's whole UI (see `studioScale.ts`). 1 is 100%. */
export function setStudioScale(scale: number): void {
  if (scale === getStudioScale()) return
  storeStudioScale(scale)
  refreshStudioTokenSheet()
}

/** Reduce Studio's motion whatever the system says; `false` follows it. */
export function setStudioMotionReduced(reduced: boolean): void {
  if (reduced === motionReduced) return
  motionReduced = reduced
  refreshStudioTokenSheet()
}

/** Dark, light, or in step with the system. */
export function setStudioColorScheme(setting: StudioColorSchemeSetting): void {
  if (setting === colorScheme) return
  colorScheme = setting
  refreshStudioTokenSheet()
  // After the sheet, so what redraws on this reads the new tokens.
  storeColorSchemeSetting(setting)
}

/** A theme's knobs, which win over the accent. For `applyStudioTheme`. */
export function setStudioThemeKnobs(knobs: ThemeKnobs): void {
  themeKnobs = knobs
  refreshStudioTokenSheet()
}

/** The design tokens for the current accent and theme. */
export function getStudioDesignTokens(
  scheme: StudioColorScheme = 'dark',
): StudioTokens {
  const hex = getStudioAccentHex()
  return deriveStudioTokens({
    scheme,
    ...(hex !== studioAccentHex && {
      action: hex,
      selection: hex,
      keyframe: hex,
    }),
    ...themeKnobs[scheme],
  })
}

/** The light tokens that aren't the same on dark. */
function lightOnlyTokens(dark: StudioTokens): StudioTokens {
  return Object.fromEntries(
    Object.entries(getStudioDesignTokens('light')).filter(
      ([name, value]) => dark[name as keyof StudioTokens] !== value,
    ),
  )
}

/**
 * Icons draw with `currentColor`, which is a translucent ink. Where two
 * strokes of an icon meet or cross, the translucent colour is painted twice,
 * leaving a stronger joint. Flatten the SVG's colour onto the panel colour
 * so it's opaque and looks the same as the translucent one over the panel.
 * Opaque colours (alpha 1) pass through unchanged.
 */
const ICON_INK_RULE = `svg{color:rgb(from currentColor ${['r', 'g', 'b']
  .map((c) => `calc(${c}*alpha + var(--studio-panel-${c})*(1 - alpha))`)
  .join(' ')} / 1)}`

/** On a styled shadow host that is itself in Studio, such as in a pane. */
export const insideStudioAttr = 'data-inside-studio'

/**
 * (Re)register the `:host` token sheet. `:root` covers the faux root used in
 * visual regression tests.
 */
export function refreshStudioTokenSheet(): void {
  const tokens = getStudioDesignTokens()
  // Native controls too. `!important` for the reset, as with `zoom` below.
  const light = `:host,:root{${studioTokensToCss(
    lightOnlyTokens(tokens),
  )}}:host{color-scheme:light!important;}`
  const scale = getStudioScale()
  const reducedMotion = `:host,:root{${studioTokensToCss(
    studioReducedMotionTokens(tokens),
  )}}`
  registerStudioStyles(
    'studio-tokens',
    `:host,:root{${studioTokensToCss(tokens)}}` +
      (colorScheme === 'dark'
        ? ''
        : colorScheme === 'light'
          ? light
          : `@media (prefers-color-scheme: light){${light}}`) +
      // Not on `:root`: that would scale a page.
      // `!important` because the later reset sheet sets every `:host` property.
      (scale === 1
        ? ''
        : // Not inside Studio either: the zoom around it already applies.
          `:host(:not([${insideStudioAttr}])){--studio-scale:${scale};zoom:${scale}!important;}`) +
      (motionReduced
        ? reducedMotion
        : `@media (prefers-reduced-motion: reduce){${reducedMotion}}`) +
      ICON_INK_RULE,
  )
}
