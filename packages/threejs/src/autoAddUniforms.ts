import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {PropPathInput} from './config'
import {getBackstageThreejsConfig, resolveAutoAddObjectOptions} from './config'
import {
  buildSheetObjectPathOptions,
  mergeTopLevelPropPaths,
} from './propPathOptions'
import {createChangeTracker} from './changedValues'
import {createHelperSheetObject, sheetObjectId} from './registrationGuard'
import {claimUniforms, releaseUniforms} from './tslUniforms'
import {createTextureSlotApplier} from './textureUtils'
import {applyUniforms, buildUniformsConfig} from './uniformProps'
import type {UniformGuiMap, UniformMap} from './uniformProps'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'

/** Options for {@link autoAddUniforms}. */
export type AutoAddUniformsOptions = {
  /** Default: `'Uniforms'`. */
  objectKey?: string
  namespace?: string
  /** Uniform names to skip (merged with `configureBackstageThreejs` uniform excludes). */
  exclude?: readonly string[]
  /** Only track these uniform names. */
  include?: readonly string[]
  /**
   * Range/step hints per uniform, e.g. `{uProgress: {min: 0, max: 1}}` or
   * `{uOffset: {x: {min: -1, max: 1}}}`. A uniform's own `gui` wins.
   */
  gui?: UniformGuiMap
  additionalConfig?: Record<string, unknown>
  transient?: PropPathInput
  static?: PropPathInput
}

/**
 * Register a map of uniforms on a Backstage sheet and keep their `.value`s in
 * sync. Works with TSL nodes from `three/tsl` (`uniform()`, `texture()`) and
 * classic `{value}` uniforms, so one object can drive uniforms shared by
 * several materials.
 *
 * Numbers (int/uint nodes step by 1), booleans, `Color`, `Vector2/3/4` and
 * textures become props; matrices and arrays are skipped. Colors and vectors
 * are updated in place.
 *
 * @example
 * ```ts
 * import {uniform, texture} from 'three/tsl'
 *
 * const uniforms = {
 *   uProgress: uniform(0),
 *   uTint: uniform(new Color('#ff6600')),
 *   uNoise: texture(noiseTexture),
 * }
 * autoAddUniforms(uniforms, sheet, {
 *   objectKey: 'Hero / Shader',
 *   gui: {uProgress: {min: 0, max: 1}},
 * })
 * ```
 */
export function autoAddUniforms(
  uniforms: UniformMap,
  sheet: ISheet,
  options: AutoAddUniformsOptions = {},
): ISheetObject {
  if (!uniforms || typeof uniforms !== 'object') {
    throw new Error('autoAddUniforms() requires a map of uniforms.')
  }

  if (!sheet) {
    throw new Error('autoAddUniforms() requires a Backstage sheet.')
  }

  const objectKey = `${options.namespace ?? ''}${
    options.objectKey ?? 'Uniforms'
  }`
  const defaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const resolved = resolveAutoAddObjectOptions({
    exclude: options.exclude ? {uniforms: options.exclude} : undefined,
    include: options.include ? {uniforms: options.include} : undefined,
  })

  const transientPaths: TransientPropPath[] = []
  const uniformsConfig = buildUniformsConfig(uniforms, {
    exclude: resolved.exclude.uniforms,
    include: resolved.include.uniforms,
    gui: options.gui,
    transientPaths,
    pathPrefix: '',
  })

  const config: Record<string, unknown> = {
    ...uniformsConfig,
    ...options.additionalConfig,
  }

  if (Object.keys(config).length === 0) {
    throw new Error(
      'autoAddUniforms() found no supported uniforms (number, boolean, Color, Vector2/3/4 or texture).',
    )
  }

  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: [
      ...transientPaths,
      ...mergeTopLevelPropPaths(defaults.transient, options.transient),
    ],
    static: mergeTopLevelPropPaths(defaults.static, options.static),
    typeLabel: 'Uniforms',
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    objectKey,
    config,
    pathOptions,
  )

  const applyTexture = createTextureSlotApplier((asset) =>
    sheet.project.getAssetUrl(asset),
  )
  const pickChanges = createChangeTracker()
  const unsubscribe = sheetObject.onValuesChange((values) => {
    const changes = pickChanges(values)
    if (changes) applyUniforms(uniforms, changes, applyTexture)
  })

  const uniformsOwner = sheetObjectId(sheet, objectKey)
  claimUniforms(uniforms, uniformsOwner)
  sheetObject.onDetach(() => {
    unsubscribe()
    releaseUniforms(uniformsOwner)
  })

  return sheetObject
}
