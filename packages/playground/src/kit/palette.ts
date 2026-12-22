/**
 * The playground's colours and radii: Studio's design system (`C · Tray`),
 * copied as plain values. Demos also build against the published packages
 * (`yarn build:dist`), where Studio's `styles/tokens` isn't importable, so this
 * file can't derive them; `palette.test.ts` checks they still match Studio's.
 */
export const palette = {
  tray: '#09090a',
  panel: '#161618',
  control: '#1f1f22',
  field: '#101012',
  accent: '#eaddcd',

  // Art colours for the demos. Studio uses them for status and version sides.
  coral: '#e8846f',
  sky: '#6fc3e8',
  yellow: '#f5d36b',
  green: '#9fd3a6',

  textPrimary: 0.93,
  textSecondary: 0.63,
  textTertiary: 0.47,
  line: 0.09,
  hover: 0.055,
  edge: 0.075,

  paneRadius: 12,
  controlRadius: 8,
} as const

const white = (alpha: number) => `rgba(255, 255, 255, ${alpha})`

/** The palette as `--pg-*` custom properties. */
export const paletteCss = `
:root {
  color-scheme: dark;
  --pg-tray: ${palette.tray};
  --pg-panel: ${palette.panel};
  --pg-control: ${palette.control};
  --pg-control-hover: #29292d;
  --pg-field: ${palette.field};
  --pg-accent: ${palette.accent};
  --pg-accent-ink: #1c1712;
  --pg-coral: ${palette.coral};
  --pg-sky: ${palette.sky};
  --pg-yellow: ${palette.yellow};
  --pg-green: ${palette.green};
  --pg-text: ${white(palette.textPrimary)};
  --pg-text-2: ${white(palette.textSecondary)};
  --pg-text-3: ${white(palette.textTertiary)};
  --pg-line: ${white(palette.line)};
  --pg-hover: ${white(palette.hover)};
  --pg-edge: inset 0 1px 0 ${white(palette.edge)};
  --pg-r-pane: ${palette.paneRadius}px;
  --pg-r: ${palette.controlRadius}px;
  --pg-font: 'Geist', system-ui, sans-serif;
  --pg-mono: 'Geist Mono', ui-monospace, monospace;
}
`
