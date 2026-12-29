/** Colours of a {@link ControlsTheme}: any CSS colour. */
export type ControlsThemeColors = {
  /** The fill of sliders, switches that are on, and focus rings. */
  accent?: string
  /** Behind the controls. The other backgrounds and the text follow it. */
  panel?: string
  /** Text and icons. */
  text?: string
  /** The controls themselves. */
  control?: string
  /** The troughs in a control, such as behind the options of a switch. */
  field?: string
}

/**
 * How the controls look. Only say what differs from the usual look. A Studio
 * theme works here too; what only Studio has is ignored.
 *
 * Colours here are for both colour modes. `dark` and `light` set them for one,
 * and win. The mode is the page's `color-scheme`, unless a theme has only one of
 * the two.
 */
export type ControlsTheme = ControlsThemeColors & {
  /** Colours in dark mode only. */
  dark?: ControlsThemeColors
  /** Colours in light mode only. */
  light?: ControlsThemeColors
  /** Corners in px. Default: 8. */
  radius?: number
  /** A font the page has loaded, or `'System UI'`. Default: the page's own. */
  uiFont?: string
  /** As `uiFont`, for numbers, or `'System mono'`. Default: `uiFont`. */
  monoFont?: string
  /** In px. Default: 13, or 15 on a touch screen. */
  textSize?: number
  /** A row in px. Default: 36, or 44 on a touch screen. */
  rowHeight?: number
  /** How long animations take, as a multiple of the usual. Default: 1. */
  durationScale?: number
}

type Colors = Required<ControlsThemeColors>

/**
 * What each colour is when a theme doesn't set it: a colour, or how it follows
 * from the others. `--_` variables are the ones the stylesheet uses.
 */
const colorDefaults: Colors = {
  accent: 'light-dark(#6b533a, #eaddcd)',
  panel: 'light-dark(#ffffff, #161618)',
  text: 'light-dark(#1b1b1d, #f0f0f1)',
  control: 'color-mix(in oklab, var(--_text) 6%, var(--_panel))',
  field: 'color-mix(in oklab, var(--_text) 9%, var(--_panel))',
}
const colorNames = Object.keys(colorDefaults) as Array<keyof Colors>

const declare = (name: keyof Colors, usual: string) =>
  `--_${name}: var(--controls-${name}, ${usual});`

/** Declares the `--_` variables, from what the page or a theme sets. */
export const colorCss = `
:host {
  ${colorNames.map((name) => declare(name, colorDefaults[name])).join('\n  ')}
}
/* Light or dark by the panel rather than the mode, so a dark panel on a light
   page can be read. */
@supports (color: oklch(from light-dark(#fff, #000) l c h)) {
  :host {
    ${declare('text', 'oklch(from var(--_panel) clamp(0.22, (0.68 - l) * 1000, 0.96) 0 0)')}
  }
}`

const systemFonts: Record<string, string> = {
  'System UI': 'system-ui, sans-serif',
  'System mono': 'ui-monospace, Menlo, Consolas, monospace',
}
const fontOf = (name: string | undefined) =>
  name && (systemFonts[name] ?? `${JSON.stringify(name)}, sans-serif`)
const px = (value: number | undefined) =>
  value === undefined ? undefined : `${value}px`

/** Sets a theme on an element, as the `--controls-*` variables in its style. */
export function applyControlsTheme(
  {style}: HTMLElement,
  theme: ControlsTheme,
): void {
  const {dark, light} = theme
  const variables: Record<string, string | undefined> = {
    radius: px(theme.radius),
    font: fontOf(theme.uiFont),
    'number-font': fontOf(theme.monoFont),
    'text-size': px(theme.textSize),
    'row-height': px(theme.rowHeight),
    'duration-scale': theme.durationScale?.toString(),
  }
  for (const name of colorNames) {
    const inLight = light?.[name] ?? theme[name]
    const inDark = dark?.[name] ?? theme[name]
    variables[name] =
      inLight === inDark
        ? inLight
        : `light-dark(${inLight ?? colorDefaults[name]}, ${inDark ?? colorDefaults[name]})`
  }
  for (const [name, value] of Object.entries(variables)) {
    if (value === undefined) style.removeProperty(`--controls-${name}`)
    else style.setProperty(`--controls-${name}`, value)
  }
  style.colorScheme = dark && !light ? 'dark' : light && !dark ? 'light' : ''
}
