import type {PageSize} from '@unseenco/backstage-shared/devServerProtocol'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getSetting,
  useSetting,
} from '@unseenco/backstage/studio/settings/settings'
import {
  previewSetting,
  saveSetting,
} from '@unseenco/backstage/studio/settings/settingsStore'
import {useMemo} from 'react'
import {builtInSizes, listPresets, withPreset} from './previewDevices'
import type {Preset} from './previewDevices'

/** The sizes the toolbar offers: Studio's, the project's, then your own. */
export function usePresets(): Preset[] {
  const project = useSetting('previewSizes')
  const own = useSetting('ownPreviewSizes')
  return useMemo(() => listPresets(builtInSizes, project, own), [project, own])
}

/** The size to preview the page at, if any. */
export function useDevicePreview():
  {preset: Preset; rotated: boolean} | undefined {
  const preview = useVal(getStudio().atomP.ahistoric.devicePreview)
  // Gone when it was taken out of the settings.
  const preset = usePresets().find(({id}) => id === preview?.device)
  return preview && preset && {preset, rotated: !!preview.rotated}
}

/** What a preset's size is without your own settings. */
export function inheritedSize({id}: Preset): Preset | undefined {
  return listPresets(builtInSizes, getSetting('previewSizes')).find(
    (preset) => preset.id === id,
  )
}

/** Changes a preset's size for you. Only shows it, unless `save` is set. */
export function resizePreset(
  preset: Preset,
  size: PageSize | undefined,
  {save}: {save: boolean},
): void {
  const sizes = withPreset(
    getSetting('ownPreviewSizes'),
    preset.label,
    size,
    inheritedSize(preset),
  )
  if (save) void saveSetting('ownPreviewSizes', sizes)
  else previewSetting('ownPreviewSizes', sizes)
}
