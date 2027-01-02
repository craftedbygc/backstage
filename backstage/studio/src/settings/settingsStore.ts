import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import type {
  DevServerProjectSettings,
  StudioTheme,
} from '@unseenco/backstage-shared/devServerProtocol'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  devServerStatus,
  writeProjectSettings,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  setStudioAccentHex,
  setStudioColorScheme,
  studioAccentHex,
  setStudioMotionReduced,
  setStudioScale,
} from '@unseenco/backstage/studio/styles/tokens'
import {isEqual} from 'lodash-es'
import {defaultSettingValues, isProjectSetting} from './definitions'
import type {
  ProjectSettingId,
  SettingId,
  SettingValue,
  SettingValues,
} from './definitions'
import {getSetting, resolveSettings, setSettingValues} from './settings'
import {
  codeTheme,
  lockedColorScheme,
  showTheme,
  studioTheme,
} from './studioTheme'

/** Values the app passed to `studio.initialize`. They win over stored ones. */
const codeSettings = new Atom<Partial<SettingValues>>({})

export function setCodeSetting<Id extends ProjectSettingId>(
  id: Id,
  value: SettingValue<Id>,
): void {
  codeSettings.set({...codeSettings.get(), [id]: value})
}

/**
 * The config file's settings as last read, kept while the dev server is away
 * so Studio doesn't change colour when it restarts.
 */
const projectSettings = new Atom<DevServerProjectSettings>({})

/** The ease presets in the config file, by name. */
export const projectEasePresets = prism(
  () => val(projectSettings.pointer.easePresets) ?? {},
)

/** Values shown while they're picked or being saved. */
const previewSettings = new Atom<Partial<SettingValues>>({})

const storedSettings = prism((): Record<string, unknown> => ({
  ...val(projectSettings.pointer),
  ...val(getStudio().atomP.ahistoric.userSettings),
  ...val(previewSettings.pointer),
}))

/**
 * The theme from code, or else the config file's. An accent from code wins over
 * the ones in a theme from the file.
 */
const themeD = prism((): StudioTheme => {
  const fromCode = codeTheme.getValue()
  if (fromCode) return fromCode
  const fromFile = val(projectSettings.pointer.theme) ?? {}
  if (val(codeSettings.pointer.accentHex) === undefined) return fromFile
  const {accent, dark, light, ...rest} = fromFile
  return {
    ...rest,
    ...(dark && {dark: {...dark, accent: undefined}}),
    ...(light && {light: {...light, accent: undefined}}),
  }
})

/** Settings that act on Studio as a whole rather than where they're read. */
function applySettings(): void {
  showTheme(themeD.getValue())
  setStudioColorScheme(
    lockedColorScheme.getValue() ?? getSetting('colorScheme'),
  )
  setStudioScale(getSetting('uiScale') / 100)
  setStudioMotionReduced(getSetting('motion') === 'reduced')
  const accentHex = getSetting('accentHex')
  setStudioAccentHex(
    accentHex === defaultSettingValues.accentHex ? studioAccentHex : accentHex,
  )
}

/**
 * Keeps the settings in step with where they're stored. Starts once Studio's
 * store has loaded, before the UI renders.
 */
export function startSettings(): VoidFn {
  const statusD = prism(() => val(devServerStatus.pointer))
  const readProjectSettings = () => {
    // Through the prism: it only reports going stale again once it's read.
    const status = statusD.getValue()
    if (status.state === 'connected' && status.settings) {
      projectSettings.set(status.settings)
    }
  }
  const valuesD = prism(() =>
    resolveSettings(val(codeSettings.pointer), val(storedSettings)),
  )
  const update = () => {
    setSettingValues(valuesD.getValue())
    applySettings()
  }

  const stops = [
    statusD.onStale(readProjectSettings),
    valuesD.onStale(update),
    themeD.onStale(applySettings),
  ]
  readProjectSettings()
  update()
  return () => stops.forEach((stop) => stop())
}

export type SettingSource = 'code' | 'theme' | 'stored' | 'default'

/**
 * Where a setting's value comes from. A stored value that matches the default
 * counts as the default. Reactive in a prism.
 */
export function settingSource(id: SettingId): SettingSource {
  if (id === 'accentHex') {
    const {accent, dark, light} = studioTheme.getValue()
    if (accent ?? dark?.accent ?? light?.accent) return 'theme'
  }
  if (val(codeSettings.pointer)[id] !== undefined) return 'code'
  const stored = val(storedSettings)[id]
  return stored === undefined || isEqual(stored, defaultSettingValues[id])
    ? 'default'
    : 'stored'
}

function setPreview(id: SettingId, value: unknown): void {
  const {[id]: _, ...rest} = previewSettings.get()
  previewSettings.set(value === undefined ? rest : {...rest, [id]: value})
}

/** Shows a value without saving it, e.g. while dragging in a colour picker. */
export function previewSetting<Id extends SettingId>(
  id: Id,
  value: SettingValue<Id> | undefined,
): void {
  setPreview(id, value)
}

/**
 * Saves a setting where it belongs: a user setting in this browser, a project
 * setting in the config file. `undefined` goes back to the default, and so does
 * picking the default value: neither leaves anything stored.
 */
export async function saveSetting<Id extends SettingId>(
  id: Id,
  value: SettingValue<Id> | undefined,
): Promise<void> {
  const shown = value ?? defaultSettingValues[id]
  const stored = isEqual(shown, defaultSettingValues[id]) ? undefined : value
  if (!isProjectSetting(id)) {
    getStudio().transaction(({stateEditors}) => {
      stateEditors.studio.ahistoric.setUserSetting({id, value: stored})
    })
    setPreview(id, undefined)
    return
  }
  setPreview(id, shown)
  const result = await writeProjectSettings({[id]: stored ?? null})
  setPreview(id, undefined)
  if (!result.ok) notify.error('Couldn’t save the setting', result.message)
}

/** Whether the Settings pane has the right-hand area. */
export const settingsPaneOpen = new Atom<boolean>(false)

/** The list of keyboard shortcuts, over the whole Studio. */
export const shortcutsDialogOpen = new Atom<boolean>(false)

export function toggleSettingsPane(open?: boolean): void {
  settingsPaneOpen.set(open ?? !settingsPaneOpen.get())
}
