import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {palette} from './palette'

describe('playground palette', () => {
  test("matches Studio's design tokens", () => {
    const t = studioTokenDefaults
    expect(palette).toEqual({
      tray: t.trayBg,
      panel: t.panelBg,
      control: t.controlBg,
      field: t.fieldBg,
      accent: t.action,
      coral: t.sideRemote,
      sky: t.sideLocal,
      yellow: t.unsaved,
      green: t.ok,
      textPrimary: t.textPrimary,
      textSecondary: t.textSecondary,
      textTertiary: t.textTertiary,
      line: t.line,
      hover: t.hover,
      edge: t.edge,
      paneRadius: t.paneRadius,
      controlRadius: t.controlRadius,
    })
  })
})
