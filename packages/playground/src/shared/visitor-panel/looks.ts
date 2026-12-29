import type {ControlsTheme} from '@unseenco/backstage/controls/elements'

/** Three looks for the same panel: its own, and two that a brand might have. */
export const looks: Array<{name: string; theme: ControlsTheme}> = [
  {
    name: 'Paper',
    theme: {light: {accent: '#d4492a', panel: '#fdfcf9'}, uiFont: 'Geist'},
  },
  {
    name: 'Night',
    theme: {dark: {accent: '#8fb4ff', panel: '#10131c'}, radius: 14},
  },
  {
    name: 'Riso',
    theme: {
      light: {accent: '#1c1c1c', panel: '#ff8fb8', control: '#ffa6c7'},
      radius: 0,
      uiFont: 'Geist Mono',
      textSize: 12,
      rowHeight: 32,
    },
  },
]
