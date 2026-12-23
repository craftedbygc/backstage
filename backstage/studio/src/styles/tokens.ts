/**
 * Studio design tokens (direction C · Tray).
 *
 * Source of truth for Studio's design system. Ported from the signed-off
 * canvas (`planning/studio-ui-refresh/tokens.css` and the `studioDerive()` rule
 * in the Tray-Tokens board). Every token is emitted as a `--studio-*` custom
 * property on the shadow root's `:host`, so a canvas name `--panel` is
 * `--studio-panel` here.
 *
 * A handful of knobs (colour roles, backgrounds, opacities, radii, type,
 * density, layout, motion) drive every token. Colour roles derive their ink,
 * text, soft and line colours from one hex each; `studio.initialize({accentHex})`
 * sets the action, selection and keyframe roles together.
 *
 * {@link refreshStudioTokenSheet} registers them for every Studio root.
 */

import {
  getStudioScale,
  storeStudioScale,
} from '@unseenco/backstage/studio/styles/studioScale'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import {registerStudioStyles} from '@unseenco/backstage/studio/styles/styleRegistry'

export type StudioTokenKnobs = {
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

  /** White opacities. */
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

/** `--studio-<name>` → value. */
export type StudioTokens = Record<`--studio-${string}`, string>

type Rgb = [number, number, number]

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

function parseHex(value: string): Rgb | undefined {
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

const hexOf = (c: Rgb) =>
  '#' + c.map((u) => ('0' + u.toString(16)).slice(-2)).join('')

/** Rounds to 3 decimals and clamps at 0, like the canvas. */
const f3 = (x: number) => String(Math.round(Math.max(0, x) * 1000) / 1000)

const white = (alpha: number) => `rgba(255,255,255,${f3(alpha)})`

const lift = (c: Rgb, t: number) =>
  `rgb(${c.map((u) => Math.round(u + (255 - u) * t)).join(',')})`

function relativeLuminance([r, g, b]: Rgb) {
  const lin = (u: number) => {
    u = u / 255
    return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * A colour role derived from one hex:
 * - `ink`: text on a fill of the role (dark for light roles, white otherwise)
 * - `text`: the role as text on dark panels (halfway to white)
 * - `alpha(x)`: the role at an opacity (soft fills ≈ .13, lines .55, rings .75)
 */
export function deriveStudioRole(hex: string) {
  const c = parseHex(hex)
  if (!c) throw new Error(`Not a hex colour: ${hex}`)
  const [r, g, b] = c
  const light = relativeLuminance(c) > 0.25
  return {
    base: hexOf(c),
    ink: light
      ? `rgb(${Math.round(r * 0.14)},${Math.round(g * 0.14)},${Math.round(
          b * 0.14,
        )})`
      : '#ffffff',
    text: lift(c, 0.5),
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
  const k: StudioTokenKnobs = {...studioTokenDefaults}
  for (const [key, value] of Object.entries(overrides) as Array<
    [keyof StudioTokenKnobs, unknown]
  >) {
    if (value === undefined || value === null || value === '') continue
    const def = studioTokenDefaults[key]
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
  const s: Record<string, string> = {}

  // colour roles
  const act = deriveStudioRole(k.action)
  const sel = deriveStudioRole(k.selection)
  const key = deriveStudioRole(k.keyframe)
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
  s['kf-sel'] = '#ffffff'
  s['kf-sel-ring'] = key.alpha(0.75)
  s['kf-sel-span'] = 'rgba(255,255,255,.5)'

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
  s['chip-hover'] = lift(ctl, 0.03)
  s['seg-on'] = lift(ctl, 0.06)
  s['field'] = hexOf(parseHex(k.fieldBg)!)
  s['seg-bg'] = hexOf(parseHex(k.fieldBg)!)
  s['pop'] = hexOf(parseHex(k.popoverBg)!)
  s['vp-bg'] = hexOf(parseHex(k.viewportBg)!)

  // text
  s['text'] = white(k.textPrimary)
  s['text-2'] = white(k.textSecondary)
  s['text-3'] = white(k.textTertiary)
  s['text-4'] = white(k.textDisabled)

  // lines, edges, overlays
  s['line'] = white(k.line)
  s['line-soft'] = white(k.line - 0.03)
  s['line-strong'] = 'rgba(255,255,255,.18)'
  s['field-line'] = white(k.line - 0.01)
  s['field-line-hover'] = white(k.line + 0.05)
  s['hover'] = white(k.hover)
  s['press'] = white(k.hover + 0.025)
  s['chip-ring'] = 'inset 0 1px 0 rgba(255,255,255,.035)'
  s['chip-ring-hover'] = 'inset 0 0 0 1px rgba(255,255,255,.11)'
  s['chip-shadow'] = '0 4px 12px rgba(0,0,0,.35)'
  s['edge'] = `inset 0 1px 0 ${white(k.edge)}`
  s['edge-strong'] = `inset 0 1px 0 ${white(k.edgeStrong)}`
  s['pop-line'] = white(k.line + 0.01)
  s['pop-shadow'] = '0 18px 44px rgba(0,0,0,.6),0 2px 8px rgba(0,0,0,.4)'
  s['menu-hl'] = white(k.hover + 0.015)
  // Floating surfaces only (panes, toolbar capsules): one soft layer.
  s['pane-shadow'] = '0 4px 8px rgb(0 0 0 / 24%)'
  s['float-shadow'] = '0 24px 60px rgba(0,0,0,.55),0 2px 10px rgba(0,0,0,.35)'
  s['tip'] = '#f4f4f5'
  s['tip-ink'] = s['bg']
  s['grid'] = 'rgba(255,255,255,.04)'
  s['grid-row'] = 'rgba(255,255,255,.05)'
  s['track-bg'] = 'rgba(255,255,255,.03)'
  s['past-end'] = 'rgba(0,0,0,.3)'

  // status
  const unsaved = deriveStudioRole(k.unsaved)
  const danger = deriveStudioRole(k.danger)
  const ok = deriveStudioRole(k.ok)
  s['unsaved'] = unsaved.base
  s['unsaved-soft'] = unsaved.alpha(0.13)
  s['danger'] = danger.base
  s['danger-soft'] = danger.alpha(0.13)
  s['ok'] = ok.base
  s['ok-soft'] = ok.alpha(0.13)

  // version sides
  s['side-remote'] = deriveStudioRole(k.sideRemote).base
  s['side-local'] = deriveStudioRole(k.sideLocal).base
  s['side-published'] = deriveStudioRole(k.sidePublished).base

  // graph editor and colour picker
  s['curve-a'] = '#e8846f'
  s['curve-b'] = '#6fc3e8'
  s['handle-ring'] = '0 0 0 2px #fff,0 0 0 3px rgba(0,0,0,.4)'
  s['checker'] =
    'linear-gradient(45deg,#555 25%,transparent 25%,transparent 75%,#555 75%),linear-gradient(45deg,#555 25%,#888 25%,#888 75%,#555 75%)'
  s['cp-sv-bg'] =
    'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(218 100% 50%))'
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

/** The design tokens for the current accent. */
export function getStudioDesignTokens(): StudioTokens {
  const hex = getStudioAccentHex()
  return deriveStudioTokens(
    hex === studioAccentHex ? {} : {action: hex, selection: hex, keyframe: hex},
  )
}

/**
 * Icons draw with `currentColor`, which is a translucent white. Where two
 * strokes of an icon meet or cross, the translucent colour is painted twice,
 * leaving a brighter joint. Flatten the SVG's colour onto the panel colour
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
  const scale = getStudioScale()
  const reducedMotion = `:host,:root{${studioTokensToCss(
    studioReducedMotionTokens(tokens),
  )}}`
  registerStudioStyles(
    'studio-tokens',
    `:host,:root{${studioTokensToCss(tokens)}}` +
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
