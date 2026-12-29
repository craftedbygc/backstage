/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {DEV_SERVER_PROJECT_SETTINGS} from '@unseenco/backstage-shared/devServerProtocol'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {resetStudioFieldsInPersistentState} from '@unseenco/backstage/studio/StudioStore/resetPersistentState'
import {getStudioScale} from '@unseenco/backstage/studio/styles/studioScale'
import {getStudioColorScheme} from '@unseenco/backstage/studio/styles/studioColorScheme'
import {trackRowHeight} from '@unseenco/backstage/studio/styles/theme'
import {
  getStudioAccentHex,
  getStudioDesignTokens,
  studioAccentHex,
} from '@unseenco/backstage/studio/styles/tokens'
import {
  defaultSettingValues,
  isProjectSetting,
  isValidSettingValue,
  settingDefs,
  settingIds,
} from './definitions'
import type {SettingDef} from './definitions'
import {listPresets} from '@unseenco/backstage/studio/devicePreview/previewDevices'
import {resizePreset} from '@unseenco/backstage/studio/devicePreview/usePreviewSizes'
import {getSetting, resolveSettings} from './settings'
import {lockedColorScheme, setCodeTheme} from './studioTheme'
import {
  easePresets,
  setCodeEasePresets,
} from '@unseenco/backstage/studio/easing/easePresets'
import {
  previewSetting,
  saveSetting,
  settingSource,
  startSettings,
} from './settingsStore'

describe('setting definitions', () => {
  test('every default is a valid value', () => {
    for (const id of settingIds) {
      expect([
        id,
        isValidSettingValue(id, (settingDefs[id] as SettingDef).default),
      ]).toEqual([id, true])
    }
  })

  test('the dev server knows every project setting, and no others', () => {
    // Ease presets are edited where eases are picked, and a theme in the file.
    expect(
      [...settingIds.filter(isProjectSetting), 'easePresets', 'theme'].sort(),
    ).toEqual(Object.keys(DEV_SERVER_PROJECT_SETTINGS).sort())
  })

  test('code beats stored, stored beats the default', () => {
    const stored = {accentHex: '#112233', numberPrecision: 5}
    const values = resolveSettings({accentHex: '#abcdef'}, stored)
    expect(values.accentHex).toBe('#abcdef')
    expect(values.numberPrecision).toBe(5)
    expect(values.uiScale).toBe(100)
  })

  test('stored values that aren’t valid, or known, are ignored', () => {
    expect(
      resolveSettings(
        {},
        {uiScale: 37, tooltips: 'yes', accentHex: 'red', gone: true},
      ),
    ).toEqual(defaultSettingValues)
  })
})

describe('storing settings', () => {
  let stop: (() => void) | undefined

  beforeEach(async () => {
    await setupTestSheet({staticOverrides: {byObject: {}}})
    stop = startSettings()
  })

  afterEach(async () => {
    for (const id of settingIds) {
      if (!isProjectSetting(id)) await saveSetting(id, undefined)
    }
    stop?.()
    devServerStatus.set({state: 'disabled'})
    jest.restoreAllMocks()
  })

  const userSettings = () => val(getStudio().atomP.ahistoric.userSettings)

  test('a user setting is kept in Studio’s state and applies at once', async () => {
    expect(settingSource('uiScale')).toBe('default')
    await saveSetting('uiScale', 125)
    expect(userSettings()).toEqual({uiScale: 125})
    expect(getSetting('uiScale')).toBe(125)
    expect(settingSource('uiScale')).toBe('stored')
    expect(getStudioScale()).toBe(1.25)

    await saveSetting('uiScale', undefined)
    expect(userSettings()).toEqual({})
    expect(getStudioScale()).toBe(1)
  })

  test('picking the default again leaves nothing stored', async () => {
    await saveSetting('uiScale', 125)
    await saveSetting('uiScale', defaultSettingValues.uiScale)
    expect(userSettings()).toEqual({})
    expect(settingSource('uiScale')).toBe('default')
  })

  test('user settings aren’t undo steps', async () => {
    const before = val(getStudio().atomP.historic)
    await saveSetting('tooltips', false)
    expect(val(getStudio().atomP.historic)).toBe(before)
  })

  test('“Reset state” keeps them', () => {
    const state = {
      historic: {innerState: {coreByProject: {}}},
      ahistoric: {coreByProject: {}, pinOutline: true, userSettings: {a: 1}},
    }
    const {ahistoric} = resetStudioFieldsInPersistentState(state as any)
    expect(ahistoric.userSettings).toEqual({a: 1})
    expect(ahistoric.pinOutline).toBeUndefined()
  })

  test('a preview’s size is stored only while it isn’t the one it has anyway', () => {
    connect({previewSizes: {Phone: {width: 375, height: 812}}})
    const [phone] = listPresets(getSetting('previewSizes'))
    const wide = {width: 500, height: 812}

    resizePreset(phone, wide, {save: false})
    expect(getSetting('ownPreviewSizes')).toEqual({Phone: wide})
    expect(userSettings()?.ownPreviewSizes).toBeUndefined()

    resizePreset(phone, wide, {save: true})
    expect(userSettings()?.ownPreviewSizes).toEqual({Phone: wide})
    expect(settingSource('ownPreviewSizes')).toBe('stored')

    resizePreset(phone, phone, {save: true})
    expect(userSettings()?.ownPreviewSizes).toBeUndefined()
    expect(settingSource('ownPreviewSizes')).toBe('default')
    connect({})
  })

  test('a previewed value shows without being stored', () => {
    previewSetting('accentHex', '#112233')
    expect(getStudioAccentHex()).toBe('#112233')
    previewSetting('accentHex', undefined)
    expect(getStudioAccentHex()).toBe(studioAccentHex)
  })

  const connect = (settings: Record<string, unknown>) =>
    devServerStatus.set({
      state: 'connected',
      url: 'http://localhost/__backstage',
      projects: [],
      settings,
      settingsWritable: true,
    } as any)

  test('ease presets come from code and the config file; code wins', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    setCodeEasePresets({
      Pop: {type: 'spring', bounce: 0.4},
      Broken: {type: 'spring', bounce: 4},
    })
    expect(warn).toHaveBeenCalledTimes(1)
    connect({easePresets: {Pop: [0, 0, 1, 1], Land: [0.2, 0.9, 0.3, 1.1]}})
    expect(easePresets.getValue()).toEqual([
      {name: 'Pop', ease: {type: 'spring', bounce: 0.4}, source: 'code'},
      {name: 'Land', ease: [0.2, 0.9, 0.3, 1.1], source: 'project'},
    ])
    setCodeEasePresets({})
    expect(easePresets.getValue().map((p) => p.source)).toEqual([
      'project',
      'project',
    ])
  })

  test('project settings follow the dev server, through every update', () => {
    // More than one: a subscription that fires once would miss the second.
    devServerStatus.set({state: 'checking'})
    connect({numberPrecision: 4})
    expect(getSetting('numberPrecision')).toBe(4)
    connect({numberPrecision: 5})
    expect(getSetting('numberPrecision')).toBe(5)
    // Kept while the server restarts.
    devServerStatus.set({state: 'absent'})
    expect(getSetting('numberPrecision')).toBe(5)
    connect({})
    expect(getSetting('numberPrecision')).toBe(3)
  })

  test('a project setting is sent to the dev server, not stored here', async () => {
    connect({})
    const fetchMock = jest.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ok: true, settings: {accentHex: '#112233'}}),
    }))
    const realFetch = globalThis.fetch
    globalThis.fetch = fetchMock as any
    try {
      await saveSetting('accentHex', '#112233')
    } finally {
      globalThis.fetch = realFetch
    }
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost/__backstage/settings')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({accentHex: '#112233'})
    expect(getSetting('accentHex')).toBe('#112233')
    expect(userSettings()?.accentHex).toBeUndefined()
    connect({})
  })

  test('picking a project setting’s default removes it from the file', async () => {
    connect({numberPrecision: 5})
    expect(settingSource('numberPrecision')).toBe('stored')
    const fetchMock = jest.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ok: true, settings: {}}),
    }))
    const realFetch = globalThis.fetch
    globalThis.fetch = fetchMock as any
    try {
      await saveSetting('numberPrecision', defaultSettingValues.numberPrecision)
    } finally {
      globalThis.fetch = realFetch
    }
    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(init.body as string)).toEqual({numberPrecision: null})
    expect(settingSource('numberPrecision')).toBe('default')
  })

  test('a default written in the config file counts as the default', () => {
    connect({numberPrecision: defaultSettingValues.numberPrecision})
    expect(settingSource('numberPrecision')).toBe('default')
    connect({})
  })

  describe('themes', () => {
    const token = (name: string, scheme?: 'light') =>
      getStudioDesignTokens(scheme)[`--studio-${name}`]

    beforeEach(() => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
    })
    afterEach(() => {
      connect({})
      setCodeTheme(undefined)
    })

    test('the config file’s theme applies, and says it sets the accent', () => {
      connect({accentHex: '#112233', theme: {rowHeight: 28}})
      expect(token('kf')).toBe('#112233')
      expect(trackRowHeight.get()).toBe(22)
      expect(settingSource('accentHex')).toBe('stored')

      connect({
        accentHex: '#112233',
        theme: {dark: {accent: '#5b6cff'}, light: {}},
      })
      expect(token('kf')).toBe('#5b6cff')
      expect(token('kf', 'light')).toBe('#112233')
      expect(trackRowHeight.get()).toBe(26)
      expect(settingSource('accentHex')).toBe('theme')
    })

    test('a theme for one colour mode wins over the setting, and gives it back', async () => {
      await saveSetting('colorScheme', 'light')
      connect({theme: {dark: {panel: '#10131c'}}})
      expect(getStudioColorScheme()).toBe('dark')
      expect(lockedColorScheme.getValue()).toBe('dark')
      expect(getSetting('colorScheme')).toBe('light')

      connect({theme: {dark: {panel: '#10131c'}, light: {}}})
      expect(getStudioColorScheme()).toBe('light')
    })

    test('a theme from code replaces the file’s, and reports what is wrong', () => {
      connect({theme: {radius: 2, accent: '#112233'}})
      setCodeTheme({accent: '#5b6cff', radius: 99})
      expect(token('kf')).toBe('#5b6cff')
      expect(token('radius')).toBe('8px')
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('theme.radius must be a number from 0 to 16.'),
      )
    })

    test('warns once about text that is hard to read', () => {
      connect({theme: {panel: '#777777'}})
      connect({theme: {panel: '#777777'}, numberPrecision: 4})
      const warnings = jest
        .mocked(console.warn)
        .mock.calls.filter(([m]) => String(m).includes('hard to read'))
      expect(warnings).toHaveLength(1)
      expect(warnings[0][0]).toContain('Small text on `panel` is')
    })
  })

  test('a failed save goes back to the old value', async () => {
    devServerStatus.set({state: 'absent'})
    await saveSetting('numberPrecision', 6)
    expect(getSetting('numberPrecision')).toBe(3)
  })
})
