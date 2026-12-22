import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import {defaultSettingValues, isValidSettingValue} from './definitions'
import type {SettingId, SettingValue, SettingValues} from './definitions'

/**
 * The values in effect. Reading them needs nothing else of Studio, so
 * primitives can; `settingsStore.ts` fills them in from where they're kept.
 */
const settingValues = new Atom<SettingValues>(defaultSettingValues)

/** For event handlers and other code outside React. */
export function getSetting<Id extends SettingId>(id: Id): SettingValue<Id> {
  return settingValues.get()[id]
}

export function useSetting<Id extends SettingId>(id: Id): SettingValue<Id> {
  return useVal(settingValues.pointer[id]) as SettingValue<Id>
}

/**
 * Where a setting's value comes from, first match wins: the app's code, what
 * is stored (the browser or the config file), the default.
 */
export function resolveSettings(
  fromCode: Partial<SettingValues>,
  stored: Record<string, unknown>,
): SettingValues {
  const values: Record<string, unknown> = {...defaultSettingValues}
  for (const id of Object.keys(values) as SettingId[]) {
    if (fromCode[id] !== undefined) values[id] = fromCode[id]
    else if (isValidSettingValue(id, stored[id])) values[id] = stored[id]
  }
  return values as SettingValues
}

/** For `settingsStore.ts`. */
export function setSettingValues(values: SettingValues): void {
  settingValues.set(values)
}
