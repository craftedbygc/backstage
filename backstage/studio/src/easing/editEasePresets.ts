import {val} from '@unseenco/backstage/dataverse'
import {
  EASE_PRESET_NAME_MAX,
  isValidEasePresetName,
} from '@unseenco/backstage-shared/devServerProtocol'
import {
  devServerStatus,
  writeProjectSettings,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {EASING_PRESETS} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import {easePresets} from './easePresets'
import type {Ease} from './easePresets'

/** Whether presets can be written to the config file. Reactive in a prism. */
export function canSaveEasePresets(): boolean {
  const status = val(devServerStatus.pointer)
  return status.state === 'connected' && !!status.settingsWritable
}

/** What's wrong with a new preset's name, if anything. */
export function easePresetNameProblem(
  name: string,
  /** The preset being renamed: it may keep its name, in another case too. */
  current?: string,
): string | undefined {
  if (name === '') return 'Give it a name.'
  if (name.length > EASE_PRESET_NAME_MAX) {
    return `Use up to ${EASE_PRESET_NAME_MAX} characters.`
  }
  if (!isValidEasePresetName(name)) return 'That name can’t be used.'
  const taken = [
    ...EASING_PRESETS.map(({label}) => label),
    ...easePresets.getValue().map((preset) => preset.name),
  ].some(
    (other) => other !== current && other.toLowerCase() === name.toLowerCase(),
  )
  return taken ? 'That name is taken.' : undefined
}

export function saveEasePreset(name: string, ease: Ease) {
  return writeProjectSettings({easePresets: {[name]: ease}})
}

export function renameEasePreset(from: string, to: string, ease: Ease) {
  return writeProjectSettings({easePresets: {[from]: null, [to]: ease}})
}

export function deleteEasePreset(name: string) {
  return writeProjectSettings({easePresets: {[name]: null}})
}

/** A preset as a line to paste, valid in both the config file and code. */
export function easePresetLine(name: string, ease: Ease): string {
  const value = JSON.stringify(ease).replace(/[,:]/g, '$& ')
  return `${JSON.stringify(name)}: ${value}`
}
