import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import {buildMaterialProps} from './buildMaterialProps'
import type {UniformGuiMap, UniformMap} from './uniformProps'
import type {ExcludeInput, PropPathInput} from './config'
import {getBackstageThreejsConfig, resolveAutoAddObjectOptions} from './config'
import {
  buildSheetObjectPathOptions,
  mergePropPathInputs,
} from './propPathOptions'
import {
  clearMaterialEntry,
  getMaterialEntry,
  setMaterialEntry,
} from './materialRegistry'

/** Material prop/uniform keys to exclude when auto-adding a material-only object. */
export type AutoAddMaterialExcludeConfig = {
  material?: readonly string[]
  uniforms?: readonly string[]
}

/** A flat list applies to material props and uniforms. */
export type AutoAddMaterialExcludeInput =
  | readonly string[]
  | AutoAddMaterialExcludeConfig

/** Options for {@link autoAddMaterial}. */
export type AutoAddMaterialOptions = {
  objectKey?: string
  namespace?: string
  exclude?: AutoAddMaterialExcludeInput
  include?: AutoAddMaterialExcludeInput
  additionalConfig?: Record<string, unknown>
  transient?: PropPathInput
  static?: PropPathInput
  /**
   * Uniforms to show under `material.uniforms`: TSL `uniform()` / `texture()`
   * nodes for node materials, or extra classic `{value}` uniforms.
   */
  uniforms?: UniformMap
  /** Range/step hints for {@link AutoAddMaterialOptions.uniforms}. */
  uniformsGui?: UniformGuiMap
}

function toExcludeInput(
  input?: AutoAddMaterialExcludeInput,
): ExcludeInput | undefined {
  if (!input) return undefined
  if (Array.isArray(input)) return input
  const config = input as AutoAddMaterialExcludeConfig
  return {
    material: config.material,
    uniforms: config.uniforms,
  }
}

function resolveMaterialName(
  material: Material | Material[],
): string | undefined {
  if (Array.isArray(material)) {
    const named = material.find((entry) => entry.name.trim())
    return named?.name.trim()
  }
  const name = material.name.trim()
  return name || undefined
}

function resolveObjectKey(
  material: Material | Material[],
  options: AutoAddMaterialOptions,
): string {
  const baseKey =
    options.objectKey ?? resolveMaterialName(material) ?? 'Material'
  return `${options.namespace ?? ''}${baseKey}`
}

/**
 * Register a Three.js material on a Backstage sheet with auto-parsed material
 * properties (colors, scalars, vectors, textures, shader uniforms).
 *
 * Use this instead of {@link autoAddObject} when you only want material props
 * and do not need transform binding or Object3D selection sync.
 */
export function autoAddMaterial(
  material: Material | Material[],
  sheet: ISheet,
  options: AutoAddMaterialOptions = {},
): ISheetObject {
  if (!material || (Array.isArray(material) && material.length === 0)) {
    throw new Error('autoAddMaterial() requires a Three.js Material.')
  }

  if (!sheet) {
    throw new Error('autoAddMaterial() requires a Backstage sheet.')
  }

  const existing = getMaterialEntry(material)
  if (existing?.mode === 'shared') {
    // An explicit call takes ownership of an auto-split shared material.
    existing.autoCreated = false
    return existing.sheetObject
  }

  const objectKey = resolveObjectKey(material, options)
  const pathDefaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const resolved = resolveAutoAddObjectOptions({
    exclude: toExcludeInput(options.exclude),
    include: toExcludeInput(options.include),
  })
  const userTransientPaths = mergePropPathInputs(
    pathDefaults.transient,
    options.transient,
  )
  const userStaticPaths = mergePropPathInputs(
    pathDefaults.static,
    options.static,
  )

  const {
    config: materialConfig,
    applier: applyMaterial,
    transientPaths,
  } = buildMaterialProps(material, {
    excludeMaterial: resolved.exclude.material,
    excludeUniforms: resolved.exclude.uniforms,
    includeMaterial: resolved.include.material,
    includeUniforms: resolved.include.uniforms,
    getAssetUrl: (asset) => sheet.project.getAssetUrl(asset),
    uniforms: options.uniforms,
    uniformsGui: options.uniformsGui,
  })

  if (!materialConfig || !applyMaterial) {
    throw new Error('autoAddMaterial() could not parse the given material.')
  }

  const config: Record<string, unknown> = {
    ...materialConfig,
    ...options.additionalConfig,
  }

  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: [...transientPaths, ...userTransientPaths],
    static: userStaticPaths,
  })

  const sheetObject = sheet.object(
    objectKey,
    config as Parameters<ISheet['object']>[1],
    pathOptions,
  )

  const unsubscribe = sheetObject.onValuesChange((values) => {
    applyMaterial(material, values as Record<string, unknown>)
  })

  setMaterialEntry(material, {
    sheetObject,
    mode: 'shared',
    users: new Set(),
  })

  sheetObject.onDetach(() => {
    unsubscribe()
    const entry = getMaterialEntry(material)
    if (entry?.sheetObject !== sheetObject) return
    clearMaterialEntry(material)
    for (const user of entry.users ?? []) {
      if (!user.sheet.getObjects().includes(user)) continue
      user.showPropsOf(user.getShowPropsOf().filter((o) => o !== sheetObject))
    }
  })

  return sheetObject
}
