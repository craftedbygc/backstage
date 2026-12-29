import {readStudioTheme} from '@unseenco/backstage-shared/devServerProtocol'
import {
  studioThemeKnobs,
  themeColorScheme,
  themeContrastProblems,
} from './theme'
import {
  deriveStudioTokens,
  studioLightTokenDefaults,
  studioTokenDefaults,
} from './tokens'

describe('themes', () => {
  test('an empty theme changes nothing, and is readable', () => {
    expect(studioThemeKnobs({}, 'dark')).toEqual({})
    expect(themeContrastProblems({})).toEqual([])
  })

  test('a colour mode’s own colours win over the ones for both', () => {
    const theme = {
      accent: '#5b6cff',
      unsaved: '#ffcc00',
      dark: {accent: '#8f9bff'},
      light: {},
    }
    expect(studioThemeKnobs(theme, 'dark')).toMatchObject({
      action: '#8f9bff',
      selection: '#8f9bff',
      keyframe: '#8f9bff',
      unsaved: '#ffcc00',
    })
    expect(studioThemeKnobs(theme, 'light').action).toBe('#5b6cff')
  })

  test('the other backgrounds follow the panel unless they are set', () => {
    const {trayBg, panelBg, controlBg, fieldBg, popoverBg} = studioTokenDefaults
    expect(studioThemeKnobs({panel: panelBg}, 'dark')).toEqual({
      trayBg,
      panelBg,
      controlBg,
      fieldBg,
      popoverBg,
    })
    const blue = studioThemeKnobs({panel: '#10131c', tray: '#07080d'}, 'dark')
    expect(blue).toMatchObject({trayBg: '#07080d', controlBg: '#191c26'})
    expect(
      studioThemeKnobs({panel: studioLightTokenDefaults.panelBg}, 'light')
        .trayBg,
    ).toBe(studioLightTokenDefaults.trayBg)
  })

  test('one radius, text size or row height sets the ones around it', () => {
    const t = deriveStudioTokens(
      studioThemeKnobs({radius: 4, textSize: 13, rowHeight: 28}, 'dark'),
    )
    expect(t['--studio-radius']).toBe('4px')
    expect(t['--studio-pane-r']).toBe('6px')
    expect(t['--studio-r-menu']).toBe('5px')
    expect(t['--studio-lh']).toBe('17px')
    expect(t['--studio-ctl']).toBe('24px')
    expect(t['--studio-track-row']).toBe('22px')
  })

  test('controls are never taller than their row', () => {
    expect(studioThemeKnobs({controlHeight: 36}, 'dark').controlHeight).toBe(32)
  })

  test('colours for one mode only keep Studio in it', () => {
    expect(themeColorScheme({accent: '#fff'})).toBeUndefined()
    expect(themeColorScheme({dark: {}})).toBe('dark')
    expect(themeColorScheme({light: {}})).toBe('light')
    expect(themeColorScheme({dark: {}, light: {}})).toBeUndefined()
  })

  test('says what is hard to read, in the modes the theme has', () => {
    const grey = {panel: '#777777', control: '#1f1f22'}
    const problems = themeContrastProblems({dark: grey})
    expect(problems[0]).toMatch(
      /^Small text on `\w+` is \d(\.\d)?:1 in dark mode, not 4\.5:1\.$/,
    )
    expect(problems.join()).toContain('on `panel`')
    expect(problems.join()).not.toContain('on `control`')
    expect(problems.join()).not.toContain('light mode')
  })

  test('the example in the docs is readable', () => {
    expect(
      themeContrastProblems({
        accent: '#5b6cff',
        dark: {panel: '#10131c'},
        light: {panel: '#fbfaf7'},
      }),
    ).toEqual([])
  })
})

describe('readStudioTheme', () => {
  test('keeps what is valid and names the rest', () => {
    const {theme, problems} = readStudioTheme({
      accent: '#5B6CFF',
      radius: 4,
      uiFont: 'Inter',
      monoFont: 'x"; } * {color: red',
      toString: 1,
      light: 'white',
    })
    expect(theme).toEqual({accent: '#5B6CFF', radius: 4, uiFont: 'Inter'})
    expect(problems).toEqual([
      'theme.monoFont must be the name of one font.',
      "theme.toString isn't part of a theme.",
      'theme.light must be an object of colours.',
    ])
    expect(readStudioTheme('blue').problems).toEqual([
      'theme must be an object.',
    ])
  })
})
