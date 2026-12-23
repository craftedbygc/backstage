import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import type {UniformGuiMap, UniformMap} from './uniformProps'
import type {ExcludeInput, PropPathInput, SharedOption} from './config'
import {getMaterialEntry} from './materialRegistry'
import {
  createSharedMaterialObject,
  splitEmbeddedMaterial,
  splitOnOtherSheets,
} from './sharedMaterial'

/** Material prop/uniform keys to exclude when auto-adding a material-only object. */
export type AutoAddMaterialExcludeConfig = {
  material?: readonly string[]
  uniforms?: readonly string[]
}

/** A flat list applies to material props and uniforms. */
export type AutoAddMaterialExcludeInput =
  readonly string[] | AutoAddMaterialExcludeConfig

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
  /** Add the repeat and offset of the material's textures. Default `false`. */
  textureTransforms?: boolean
  /**
   * Shares the values with other sheets. See {@link SharedOption}. A material
   * used on several sheets is shared between them already, unless this is
   * `false`.
   */
  shared?: SharedOption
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
 * and do not need transform binding or Object3D selection sync. If the material
 * is already embedded in a mesh's object, its props are moved out into this
 * object and the mesh links to it.
 *
 * Call it once per sheet for a material that several scenes use. The sheets
 * share its values.
 *
 * @example
 * ```ts
 * const material = new MeshStandardMaterial({color: '#ff6600'})
 * autoAddMaterial(material, sheet, {objectKey: 'Hero / Material'})
 * ```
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

  const existing = getMaterialEntry(material, sheet)
  if (existing?.mode === 'shared') {
    // An explicit call takes ownership of an auto-split shared material.
    existing.autoCreated = false
    return existing.sheetObject
  }

  const objectKey = resolveObjectKey(material, options)
  splitOnOtherSheets(material, sheet)

  if (existing?.mode === 'embedded' && existing.hostSheetObject) {
    return splitEmbeddedMaterial(material, sheet, existing, {
      objectKey,
      autoCreated: false,
      extra: {
        uniforms: options.uniforms,
        uniformsGui: options.uniformsGui,
        textureTransforms: options.textureTransforms,
        shared: options.shared,
      },
      additionalConfig: options.additionalConfig,
    })
  }

  return createSharedMaterialObject(material, sheet, {
    objectKey,
    options: {
      exclude: toExcludeInput(options.exclude),
      include: toExcludeInput(options.include),
      transient: options.transient,
      static: options.static,
      uniforms: options.uniforms,
      uniformsGui: options.uniformsGui,
      textureTransforms: options.textureTransforms,
      shared: options.shared,
    },
    additionalConfig: options.additionalConfig,
    autoCreated: false,
  })
}
