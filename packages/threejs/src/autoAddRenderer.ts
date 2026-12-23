import {types} from '@unseenco/backstage'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {REVISION} from 'three'
import type {PropPathInput, SharedOption} from './config'
import {getBackstageThreejsConfig} from './config'
import {
  buildSheetObjectPathOptions,
  mergeTopLevelPropPaths,
} from './propPathOptions'
import {buildFromOriginalValues, connectWriter} from './sceneWriters'
import {createHelperSheetObject} from './registrationGuard'

/**
 * The renderer fields `autoAddRenderer` drives. `WebGLRenderer` and
 * `WebGPURenderer` both fit, so does anything else with these two fields.
 */
export type RendererLike = {
  toneMapping: number
  toneMappingExposure: number
}

/** Options for {@link autoAddRenderer}. */
export type AutoAddRendererOptions = {
  /** Default: `'Renderer'`. */
  objectKey?: string
  namespace?: string
  additionalConfig?: Record<string, unknown>
  /** Prop paths excluded from exported project state (`'toneMapping'`). */
  transient?: PropPathInput
  /** Prop paths saved to state but not sequenced. */
  static?: PropPathInput
  /** Shares the values with other sheets. See {@link SharedOption}. */
  shared?: SharedOption
}

/**
 * Label, three.js constant and the first release that has it. Written out as
 * numbers because importing a constant an older three.js lacks fails to bundle.
 */
const TONE_MAPPINGS: ReadonlyArray<readonly [string, number, number]> = [
  ['None', 0, 0],
  ['Linear', 1, 0],
  ['Reinhard', 2, 0],
  ['Cineon', 3, 0],
  ['ACESFilmic', 4, 0],
  ['AgX', 6, 160],
  ['Neutral', 7, 162],
]

function getToneMappingOptions(): Record<string, number> {
  const revision = parseInt(REVISION, 10)
  return Object.fromEntries(
    TONE_MAPPINGS.filter(([, , since]) => revision >= since).map(
      ([label, value]) => [label, value],
    ),
  )
}

function rendererTypeLabel(renderer: object): string {
  return (renderer as {isWebGLRenderer?: boolean}).isWebGLRenderer === true
    ? 'WebGLRenderer'
    : 'WebGPURenderer'
}

/**
 * Registers a renderer's tone mapping and exposure on a Backstage sheet.
 * Works with `WebGLRenderer` and `WebGPURenderer`.
 *
 * @param renderer - Renderer to bind
 * @param sheet - Backstage sheet that owns the new object
 * @param options - Object key, extra config, transient / static paths
 * @returns The Backstage sheet object handle
 *
 * @example
 * ```ts
 * const renderer = new WebGLRenderer()
 * autoAddRenderer(renderer, sheet)
 * ```
 */
export function autoAddRenderer(
  renderer: RendererLike,
  sheet: ISheet,
  options: AutoAddRendererOptions = {},
): ISheetObject {
  if (!renderer) {
    throw new Error('autoAddRenderer() requires a Three.js renderer.')
  }

  if (!sheet) {
    throw new Error('autoAddRenderer() requires a Backstage sheet.')
  }

  const objectKey = `${options.namespace ?? ''}${options.objectKey ?? 'Renderer'}`
  const toneMappings = getToneMappingOptions()
  const labelByValue = new Map(
    Object.entries(toneMappings).map(([label, value]) => [value, label]),
  )
  const labels = Object.fromEntries(
    Object.keys(toneMappings).map((label) => [label, label]),
  )

  const {config} = buildFromOriginalValues(renderer, () => ({
    config: {
      toneMapping: types.stringLiteral(
        labelByValue.get(renderer.toneMapping) ?? 'None',
        labels,
        {as: 'menu', label: 'toneMapping'},
      ),
      toneMappingExposure: types.number(renderer.toneMappingExposure ?? 1, {
        range: [0, Infinity],
        nudgeMultiplier: 0.01,
      }),
      ...options.additionalConfig,
    } as Record<string, unknown>,
  }))

  const defaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: mergeTopLevelPropPaths(defaults.transient, options.transient),
    static: mergeTopLevelPropPaths(defaults.static, options.static),
    typeLabel: rendererTypeLabel(renderer),
    shared: options.shared,
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    objectKey,
    config,
    pathOptions,
  )

  connectWriter(renderer, sheetObject, {
    config,
    write(changes) {
      const {toneMapping, toneMappingExposure} = changes as {
        toneMapping?: string
        toneMappingExposure?: number
      }
      if (toneMapping !== undefined && toneMapping in toneMappings) {
        renderer.toneMapping = toneMappings[toneMapping]
      }
      if (typeof toneMappingExposure === 'number') {
        renderer.toneMappingExposure = toneMappingExposure
      }
    },
  })

  return sheetObject
}
