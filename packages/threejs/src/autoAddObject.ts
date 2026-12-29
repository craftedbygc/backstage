import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Camera, Material, Mesh, Object3D} from 'three'
import {autoAddCamera} from './autoAddCamera'
import type {AutoAddCameraOptions} from './autoAddCamera'
import {buildLightProps, getLightTransformExclude} from './buildLightProps'
import type {LightValues} from './buildLightProps'
import {buildMaterialProps} from './buildMaterialProps'
import {buildMorphProps} from './buildMorphProps'
import type {MorphValues} from './buildMorphProps'
import {buildRenderingProps} from './buildRenderingProps'
import type {RenderingValues} from './buildRenderingProps'
import {buildSceneProps, isSceneObject} from './buildSceneProps'
import type {SceneValues} from './buildSceneProps'
import {buildTransformProps} from './buildTransformProps'
import type {UniformGuiMap, UniformMap} from './uniformProps'
import {createChangeTracker} from './changedValues'
import type {ExcludeInput, PropPathInput, SharedOption} from './config'
import {getBackstageThreejsConfig, resolveAutoAddObjectOptions} from './config'
import {getObjectTypeLabel} from './objectTypes'
import {
  buildSheetObjectPathOptions,
  mergePropPathInputs,
} from './propPathOptions'
import {
  getMaterialEntries,
  getMaterialEntry,
  isNamedMaterial,
  mergeShowPropsOf,
  releaseMaterialUser,
  setMaterialEntry,
} from './materialRegistry'
import type {MaterialBinding, SharedMaterialOptions} from './materialRegistry'
import {registerObjectLink, unregisterObjectLink} from './objectRegistry'
import {
  createHelperSheetObject,
  findExistingRegistration,
  sheetObjectId,
} from './registrationGuard'
import {buildFromOriginalValues, connectWriter} from './sceneWriters'
import {
  createSharedMaterialObject,
  sharedMaterialKeyFor,
  shareMaterialOfMesh,
  splitEmbeddedMaterial,
  splitOnOtherSheets,
} from './sharedMaterial'
import {releaseUniforms} from './tslUniforms'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'

/** Options for {@link autoAddObject}. */
export type AutoAddObjectOptions = {
  /** Default: the object's name, or `'Object'`. */
  objectKey?: string
  /** Prefix for `objectKey`. */
  namespace?: string
  /**
   * Props to skip. A flat list applies to every category; use
   * `{transform, material, uniforms, light, scene, rendering, morphs}` to be
   * specific.
   */
  exclude?: ExcludeInput
  /**
   * Whitelist. A flat list filters material props and uniforms; pass
   * `{light: [...]}`, `{scene: [...]}`, `{rendering: [...]}` or
   * `{morphs: [...]}` to filter those.
   */
  include?: ExcludeInput
  additionalConfig?: Record<string, unknown>
  trackMaterial?: boolean
  /**
   * Add the repeat and offset of the material's textures, as `mapTransform`,
   * `normalMapTransform`, … Default `false`.
   */
  textureTransforms?: boolean
  /**
   * Prop paths excluded from exported project state (merged with
   * `configureBackstageThreejs` defaults). Texture props from material parsing
   * are always transient. Use flat keys (`'visible'`, `'map'`) or dot paths
   * (`'transform.position'`, `'material.color'`).
   */
  transient?: PropPathInput
  /**
   * Prop paths saved to state but not sequenced (merged with
   * `configureBackstageThreejs` defaults).
   */
  static?: PropPathInput
  /**
   * Uniforms to show under `material.uniforms`: TSL `uniform()` / `texture()`
   * nodes for node materials, or extra classic `{value}` uniforms. TSL uniforms
   * named with `setName()` are found without this, except inside an `Fn()`.
   */
  uniforms?: UniformMap
  /** Range/step hints for {@link AutoAddObjectOptions.uniforms}. */
  uniformsGui?: UniformGuiMap
  /**
   * Shares the values with other sheets: `true` under the object's own key,
   * `'Car'` under that one. List what differs per scene in `local`:
   * `{key: 'Car', local: ['position']}`. See {@link SharedOption}.
   *
   * It covers the material too. A material that meshes on several sheets use is
   * shared between them without this.
   */
  shared?: SharedOption
}

function getMeshMaterial(object: Object3D): Material | Material[] | undefined {
  if ('material' in object) {
    return (object as Mesh).material
  }
  return undefined
}

function resolveObjectKey(
  object: Object3D,
  options: AutoAddObjectOptions,
): string {
  const baseKey = options.objectKey ?? (object.name.trim() || 'Object')
  return `${options.namespace ?? ''}${baseKey}`
}

function isCameraObject(object: Object3D): object is Camera {
  return (object as unknown as {isCamera?: boolean}).isCamera === true
}

function getDefaultTransformExclude(object: Object3D): string[] {
  if (isSceneObject(object)) return ['position', 'rotation', 'scale']
  return getLightTransformExclude(object)
}

/** Flat list a camera's exclude understands: transform keys and camera keys. */
function toCameraExclude(
  defaultsExclude: ExcludeInput | undefined,
  exclude: ExcludeInput | undefined,
): string[] {
  const flat: string[] = []
  for (const input of [defaultsExclude, exclude]) {
    if (!input) continue
    if (Array.isArray(input)) {
      flat.push(...(input as readonly string[]))
    } else {
      flat.push(...((input as {transform?: readonly string[]}).transform ?? []))
    }
  }
  return flat
}

/**
 * Registers a Three.js `Object3D` on a Backstage sheet with auto-parsed props:
 * transform, material, and by type `rendering` (meshes, lines, points,
 * sprites), `morphs` (meshes with named morph targets), `light` (lights) and
 * `scene` (scenes). A camera is registered with {@link autoAddCamera}. Calling
 * it again for the same object and key returns the existing object.
 *
 * Only values that change in Backstage are written to the object, so the app
 * can animate the others itself.
 *
 * An object can be on several sheets, one per scene it appears in. It then has
 * the values of the scene that is being rendered.
 *
 * @param object - Mesh or other object to bind
 * @param sheet - Backstage sheet that owns the new object
 * @param options - Object key, excludes, material tracking, etc.
 * @returns The Backstage sheet object handle
 *
 * @example
 * ```ts
 * autoAddObject(mesh, sheet, {
 *   objectKey: 'Hero',
 *   exclude: {material: ['envMapIntensity'], rendering: ['renderOrder']},
 * })
 * ```
 */
export function autoAddObject<T extends Object3D>(
  object: T,
  sheet: ISheet,
  options: AutoAddObjectOptions = {},
): ISheetObject {
  if (!object) {
    throw new Error('autoAddObject() requires a Three.js Object3D.')
  }

  if (!sheet) {
    throw new Error('autoAddObject() requires a Backstage sheet.')
  }

  const defaults = getBackstageThreejsConfig().autoAddObject ?? {}

  if (isCameraObject(object)) {
    const cameraOptions: AutoAddCameraOptions = {
      objectKey: options.objectKey,
      namespace: options.namespace,
      additionalConfig: options.additionalConfig,
      transient: options.transient,
      static: options.static,
      shared: options.shared,
      exclude: toCameraExclude(defaults.exclude, options.exclude),
    }
    return autoAddCamera(object, sheet, cameraOptions)
  }

  const objectKey = resolveObjectKey(object, options)
  const existingRegistration = findExistingRegistration(
    object,
    sheet,
    objectKey,
  )
  if (existingRegistration) return existingRegistration

  const resolved = resolveAutoAddObjectOptions(options)
  const userTransientPaths = mergePropPathInputs(
    defaults.transient,
    options.transient,
  )
  const userStaticPaths = mergePropPathInputs(defaults.static, options.static)
  const meshMaterial = getMeshMaterial(object)
  const wantsMaterial = resolved.trackMaterial ?? meshMaterial !== undefined

  const {
    config: transformOnlyConfig,
    transform,
    rendering,
    light,
    scene,
    morphs,
  } = buildFromOriginalValues(object, () => {
    const parts = {
      transform: buildTransformProps(object, {
        exclude: [
          ...getDefaultTransformExclude(object),
          ...resolved.exclude.transform,
        ],
      }),
      rendering: buildRenderingProps(object, {
        exclude: resolved.exclude.rendering,
        include: resolved.include.rendering,
      }),
      light: buildLightProps(object, {
        exclude: resolved.exclude.light,
        include: resolved.include.light,
      }),
      scene: buildSceneProps(object, {
        exclude: resolved.exclude.scene,
        include: resolved.include.scene,
        project: sheet.project,
      }),
      morphs: buildMorphProps(object, {
        exclude: resolved.exclude.morphs,
        include: resolved.include.morphs,
      }),
    }
    const props: Record<string, unknown> = {
      ...parts.transform.config,
      ...(parts.morphs.config && {morphs: parts.morphs.config}),
      ...(parts.rendering.config && {rendering: parts.rendering.config}),
      ...(parts.light.config && {light: parts.light.config}),
      ...(parts.scene.config && {scene: parts.scene.config}),
      ...options.additionalConfig,
    }
    return {...parts, config: props}
  })

  const materialOptions: SharedMaterialOptions = {
    exclude: options.exclude,
    include: options.include,
    transient: options.transient,
    static: options.static,
    uniforms: options.uniforms,
    uniformsGui: options.uniformsGui,
    textureTransforms: options.textureTransforms,
    shared: options.shared,
  }

  const config: Record<string, unknown> = {...transformOnlyConfig}
  const binding: MaterialBinding = {}
  let transientPaths: TransientPropPath[] = []
  let shareMaterialSheetObject: ISheetObject | undefined
  let embedMaterial = false
  const uniformsOwner = sheetObjectId(sheet, objectKey)

  if (wantsMaterial && meshMaterial) {
    const existing = getMaterialEntry(meshMaterial, sheet)
    const isOnOtherSheets =
      !existing && getMaterialEntries(meshMaterial).length > 0

    if (existing?.mode === 'shared') {
      shareMaterialSheetObject = existing.sheetObject
    } else if (existing?.mode === 'embedded' && existing.hostSheetObject) {
      shareMaterialSheetObject = splitEmbeddedMaterial(
        meshMaterial,
        sheet,
        existing,
        {
          objectKey: sharedMaterialKeyFor(meshMaterial),
          autoCreated: true,
          extra: {
            uniforms: options.uniforms,
            uniformsGui: options.uniformsGui,
          },
        },
      )
    } else if (
      isOnOtherSheets ||
      (getBackstageThreejsConfig().materials === 'separate' &&
        isNamedMaterial(meshMaterial))
    ) {
      splitOnOtherSheets(meshMaterial, sheet)
      shareMaterialSheetObject = createSharedMaterialObject(
        meshMaterial,
        sheet,
        {
          objectKey: sharedMaterialKeyFor(meshMaterial),
          autoCreated: true,
          options: {...materialOptions, shared: undefined},
        },
      )
    } else {
      embedMaterial = true
      const {
        config: materialConfig,
        applier,
        transientPaths: materialTransientPaths,
      } = buildMaterialProps(meshMaterial, {
        excludeMaterial: resolved.exclude.material,
        excludeUniforms: resolved.exclude.uniforms,
        includeMaterial: resolved.include.material,
        includeUniforms: resolved.include.uniforms,
        getAssetUrl: (asset) => sheet.project.getAssetUrl(asset),
        uniforms: options.uniforms,
        uniformsGui: options.uniformsGui,
        uniformsOwner,
        textureTransforms: resolved.textureTransforms,
      })
      if (materialConfig) {
        Object.assign(config, materialConfig)
      }
      binding.applyMaterial = applier
      transientPaths = [...materialTransientPaths]
    }
  }

  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: [...transientPaths, ...userTransientPaths],
    static: userStaticPaths,
    typeLabel: getObjectTypeLabel(object),
    shared: options.shared,
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    objectKey,
    config,
    pathOptions,
  )

  registerObjectLink(object, sheetObject)

  connectWriter(object, sheetObject, {
    config: transformOnlyConfig,
    select: ({material: _, ...objectValues}) => objectValues,
    write(changes) {
      const objectValues = changes as Parameters<
        typeof transform.applier
      >[1] & {
        rendering?: RenderingValues
        light?: LightValues
        scene?: SceneValues
        morphs?: MorphValues
      }
      transform.applier(object, objectValues)
      if (objectValues.rendering) {
        rendering.applier(object, objectValues.rendering)
      }
      if (objectValues.light) light.applier(object, objectValues.light)
      if (objectValues.scene) scene.applier(object, objectValues.scene)
      if (objectValues.morphs) morphs.applier(object, objectValues.morphs)
    },
  })

  // An embedded material is on this sheet only, so nothing else writes to it.
  const pickMaterialChanges = createChangeTracker()
  const unsubscribe = sheetObject.onValuesChange((values) => {
    if (!binding.applyMaterial) return
    const material = getMeshMaterial(object)
    const changes =
      material &&
      pickMaterialChanges(
        (values as Record<string, unknown>).material,
        material,
      )
    if (changes) binding.applyMaterial(material, {material: changes})
  })

  if (embedMaterial && meshMaterial) {
    setMaterialEntry(meshMaterial, {
      sheetObject,
      mode: 'embedded',
      hostSheetObject: sheetObject,
      binding,
      transformOnlyConfig,
      options: materialOptions,
    })
  }

  if (shareMaterialSheetObject && meshMaterial) {
    mergeShowPropsOf(sheetObject, shareMaterialSheetObject)
    getMaterialEntry(meshMaterial, sheet)?.users?.add(sheetObject)
    shareMaterialOfMesh(meshMaterial, sheet, options.shared)
  }

  sheetObject.onDetach(() => {
    unsubscribe()
    releaseUniforms(uniformsOwner)
    unregisterObjectLink(object, sheetObject)
    if (meshMaterial) releaseMaterialUser(meshMaterial, sheetObject)
  })

  return sheetObject
}
