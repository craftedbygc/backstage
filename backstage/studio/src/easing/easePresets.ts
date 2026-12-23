import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import type {KeyframeEase} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  isValidEase,
  isValidEasePresetName,
} from '@unseenco/backstage-shared/devServerProtocol'
import {projectEasePresets} from '@unseenco/backstage/studio/settings/settingsStore'

/** An easing: the handles of a cubic bezier as in CSS, a spring or a bounce. */
export type Ease =
  [x1: number, y1: number, x2: number, y2: number] | KeyframeEase

/**
 * Presets as code passes them. The looser types are what TypeScript makes of an imported
 * `backstage.config.json`; the values are checked when Studio starts.
 */
export type EasePresetsOption = Record<string, Ease | number[] | {type: string}>

/** Studio's own springs and bounces, next to its bezier presets. */
export const BUILT_IN_EASES: Record<string, KeyframeEase> = {
  Spring: {type: 'spring', bounce: 0.5},
  'Soft Spring': {type: 'spring', bounce: 0.25},
  // The closest spring to the classic elastic-out
  Elastic: {type: 'spring', bounce: 0.72},
  // The classic bounce-out
  Bounce: {type: 'bounce', count: 3, height: 0.25},
}

export type EasePreset = {name: string; ease: Ease; source: 'code' | 'project'}

const codePresets = new Atom<Record<string, Ease>>({})

/** The `easePresets` passed to `studio.initialize`. */
export function setCodeEasePresets(presets: EasePresetsOption): void {
  const valid: Array<[string, Ease]> = []
  for (const [name, ease] of Object.entries(presets)) {
    if (isValidEasePresetName(name) && isValidEase(ease)) {
      valid.push([name, ease])
    } else {
      console.warn(
        `studio.initialize(): easePresets[${JSON.stringify(
          name,
        )}] was ignored. An ease is [x1, y1, x2, y2], {type: 'spring', bounce} or {type: 'bounce', count, height}.`,
      )
    }
  }
  codePresets.set(Object.fromEntries(valid))
}

/**
 * The project's own presets, from code and then from the config file. One set in code
 * hides one of the same name in the file.
 */
export const easePresets = prism((): EasePreset[] => {
  const fromCode = val(codePresets.pointer)
  const fromFile = projectEasePresets.getValue()
  return [
    ...Object.entries(fromCode).map(([name, ease]): EasePreset => ({
      name,
      ease,
      source: 'code',
    })),
    ...Object.entries(fromFile)
      .filter(([name]) => !Object.prototype.hasOwnProperty.call(fromCode, name))
      .map(([name, ease]): EasePreset => ({name, ease, source: 'project'})),
  ]
})
