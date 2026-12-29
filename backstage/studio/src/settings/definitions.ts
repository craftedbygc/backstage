import {
  DEV_SERVER_PROJECT_SETTINGS,
  isValidPreviewSizes,
  isValidProjectSetting,
} from '@unseenco/backstage-shared/devServerProtocol'
import type {
  DevServerProjectSettings,
  PreviewSizes,
} from '@unseenco/backstage-shared/devServerProtocol'
import {DEFAULT_NUMBER_PRECISION} from '@unseenco/backstage-shared/propTypes/numberPrecision'

/**
 * Every setting in Studio's Settings pane. The pane, storage and validation
 * all read this list, so a new user setting is one entry here plus a
 * `useSetting('id')` (or `getSetting('id')`) where it takes effect.
 *
 * - `scope: 'user'` settings live in this browser's Studio state.
 * - `scope: 'project'` settings live in `backstage.config.json`, written by
 *   the dev server. Their ids and rules are part of its protocol, so a new one
 *   is also added to `DevServerProjectSettings` there.
 */
const defineSettings = <T extends Record<string, SettingDef>>(defs: T): T =>
  defs

type SettingBase = {
  scope: 'user' | 'project'
  /** The heading the row sits under. */
  group: string
  label: string
  hint?: string
  /** Left out of the pane in Studio Lite, which has no sequencer. */
  notInLite?: boolean
}

export type SettingDef = SettingBase &
  (
    | {
        type: 'choice'
        options: readonly {value: string | number; label: string}[]
        default: string | number
      }
    | {type: 'boolean'; default: boolean}
    | {type: 'color'; default: string}
    | {type: 'previewSizes'; default: PreviewSizes}
  )

const percent = (value: number) => ({value, label: `${value}%`})

const precisionOptions = Array.from(
  {length: DEV_SERVER_PROJECT_SETTINGS.numberPrecision.max + 1},
  (_, value) => ({value, label: String(value)}),
)

export const settingDefs = defineSettings({
  colorScheme: {
    scope: 'user',
    group: 'Appearance',
    label: 'Colour mode',
    hint: 'System follows your computer’s light or dark mode.',
    type: 'choice',
    options: [
      {value: 'system', label: 'System'},
      {value: 'light', label: 'Light'},
      {value: 'dark', label: 'Dark'},
    ],
    default: 'system' as 'system' | 'light' | 'dark',
  },
  uiScale: {
    scope: 'user',
    group: 'Appearance',
    label: 'UI scale',
    hint: 'The size of everything in Studio. Your page is unchanged.',
    type: 'choice',
    options: [80, 90, 100, 110, 125, 150].map(percent),
    default: 100 as number,
  },
  motion: {
    scope: 'user',
    group: 'Appearance',
    label: 'Motion',
    hint: 'Reduced keeps Studio’s menus and panels from moving.',
    type: 'choice',
    options: [
      {value: 'system', label: 'System'},
      {value: 'reduced', label: 'Reduced'},
    ],
    default: 'system' as 'system' | 'reduced',
  },
  tooltips: {
    scope: 'user',
    group: 'Appearance',
    label: 'Tooltips',
    hint: 'Names and shortcuts when you hover a control.',
    type: 'boolean',
    default: true as boolean,
  },
  numberDragSpeed: {
    scope: 'user',
    group: 'Editing',
    label: 'Number drag speed',
    hint: 'How fast a value changes when you drag it. Alt is always finer.',
    type: 'choice',
    options: [
      {value: 0.5, label: '0.5×'},
      {value: 1, label: '1×'},
      {value: 2, label: '2×'},
    ],
    default: 1 as number,
  },
  sequencerWheel: {
    scope: 'user',
    group: 'Editing',
    label: 'Sequencer scroll wheel',
    hint: 'Ctrl + wheel does the other one.',
    notInLite: true,
    type: 'choice',
    options: [
      {value: 'scroll', label: 'Scroll'},
      {value: 'zoom', label: 'Zoom'},
    ],
    default: 'scroll' as 'scroll' | 'zoom',
  },
  confirmPublish: {
    scope: 'user',
    group: 'Editing',
    label: 'Confirm before publishing',
    hint: 'Ask before Publish overwrites the state file.',
    type: 'boolean',
    default: true as boolean,
  },
  ownPreviewSizes: {
    scope: 'user',
    group: 'Preview',
    label: 'Preview sizes',
    hint: 'What Page size in the toolbar offers you. Dragging a preview’s edge changes its size here.',
    type: 'previewSizes',
    default: {} as PreviewSizes,
  },
  updateNotifications: {
    scope: 'user',
    group: 'Updates',
    label: 'New version notices',
    hint: 'Asks npm once a day for a newer Backstage.js.',
    type: 'boolean',
    default: true as boolean,
  },
  accentHex: {
    scope: 'project',
    group: 'Studio',
    label: 'Accent colour',
    hint: 'Studio’s buttons, selection and keyframes.',
    type: 'color',
    // What Studio's own colours look like, rather than `studioAccentHex`, which
    // only names them. `applySettings` maps one to the other.
    default: '#eaddcd' as string,
  },
  collapseOutlineFolders: {
    scope: 'project',
    group: 'Studio',
    label: 'Collapse outline folders',
    hint: 'Folders you haven’t opened start collapsed.',
    type: 'boolean',
    default: false as boolean,
  },
  numberPrecision: {
    scope: 'project',
    group: 'Studio',
    label: 'Number precision',
    hint: 'Decimal places, unless a project or prop sets its own.',
    type: 'choice',
    options: precisionOptions,
    default: DEFAULT_NUMBER_PRECISION as number,
  },
  previewSizes: {
    scope: 'project',
    group: 'Preview',
    label: 'Preview sizes',
    hint: 'What Page size in the toolbar offers everyone on the project.',
    type: 'previewSizes',
    default: {} as PreviewSizes,
  },
})

export type SettingId = keyof typeof settingDefs
export type SettingValue<Id extends SettingId> =
  (typeof settingDefs)[Id]['default']
export type SettingValues = {[Id in SettingId]: SettingValue<Id>}
export type ProjectSettingId = keyof DevServerProjectSettings & SettingId
export type UserSettingId = Exclude<SettingId, ProjectSettingId>

export const settingIds = Object.keys(settingDefs) as SettingId[]

export const defaultSettingValues = Object.fromEntries(
  settingIds.map((id) => [id, settingDefs[id].default]),
) as SettingValues

export function isProjectSetting(id: SettingId): id is ProjectSettingId {
  return settingDefs[id].scope === 'project'
}

/** Stored values can be stale or edited by hand, so nothing trusts them. */
export function isValidSettingValue(id: SettingId, value: unknown): boolean {
  if (isProjectSetting(id)) return isValidProjectSetting(id, value)
  const def = settingDefs[id] as SettingDef
  switch (def.type) {
    case 'choice':
      return def.options.some((o) => o.value === value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'color':
      return (
        typeof value === 'string' &&
        /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)
      )
    case 'previewSizes':
      return isValidPreviewSizes(value)
  }
}
