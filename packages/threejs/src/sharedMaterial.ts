import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import {buildMaterialProps} from './buildMaterialProps'
import {createChangeTracker} from './changedValues'
import {getBackstageThreejsConfig, resolveAutoAddObjectOptions} from './config'
import {
  clearMaterialEntry,
  getMaterialEntry,
  mergeShowPropsOf,
  setMaterialEntry,
} from './materialRegistry'
import type {
  MaterialRegistryEntry,
  SharedMaterialOptions,
} from './materialRegistry'
import {getMaterialTypeLabel, getObjectTypeLabel} from './objectTypes'
import {getObject3DForSheetObject} from './objectRegistry'
import {
  buildSheetObjectPathOptions,
  mergePropPathInputs,
} from './propPathOptions'
import {createHelperSheetObject, sheetObjectId} from './registrationGuard'
import {releaseUniforms} from './tslUniforms'

const usersOf = new WeakMap<ISheetObject, Set<ISheetObject>>()

/**
 * Creates the Backstage object that owns a material's props and drives the
 * material. The one place a material object is built, for explicit
 * `autoAddMaterial()` calls and the shared-material split alike.
 */
export function createSharedMaterialObject(
  material: Material | Material[],
  sheet: ISheet,
  args: {
    objectKey: string
    options: SharedMaterialOptions
    additionalConfig?: Record<string, unknown>
    /** Created by the auto-split, so it is detached with its last user. */
    autoCreated: boolean
    users?: Set<ISheetObject>
  },
): ISheetObject {
  const {options} = args
  const pathDefaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const resolved = resolveAutoAddObjectOptions({
    exclude: options.exclude,
    include: options.include,
    textureTransforms: options.textureTransforms,
  })
  const uniformsOwner = sheetObjectId(sheet, args.objectKey)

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
    uniformsOwner,
    textureTransforms: resolved.textureTransforms,
  })

  if (!materialConfig || !applyMaterial) {
    throw new Error('autoAddMaterial() could not parse the given material.')
  }

  const config: Record<string, unknown> = {
    ...materialConfig,
    ...args.additionalConfig,
  }

  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: [
      ...transientPaths,
      ...mergePropPathInputs(pathDefaults.transient, options.transient),
    ],
    static: mergePropPathInputs(pathDefaults.static, options.static),
    typeLabel: getMaterialTypeLabel(material),
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    args.objectKey,
    config,
    pathOptions,
  )

  const pickChanges = createChangeTracker()
  const unsubscribe = sheetObject.onValuesChange((values) => {
    const changes = pickChanges(values)
    if (changes) applyMaterial(material, changes)
  })

  // Two materials with the same name share an object, which stays until the
  // last mesh that uses either is gone.
  const users = usersOf.get(sheetObject) ?? new Set()
  usersOf.set(sheetObject, users)
  for (const user of args.users ?? []) users.add(user)

  setMaterialEntry(material, {
    sheetObject,
    mode: 'shared',
    users,
    autoCreated: args.autoCreated,
    options,
  })

  sheetObject.onDetach(() => {
    unsubscribe()
    releaseUniforms(uniformsOwner)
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

/**
 * Moves a material's props out of the mesh object that embeds them into their
 * own shared object, and links the mesh to it with `showPropsOf`.
 *
 * The shared object uses the options of the first (host) registration, plus
 * any extra uniforms given by whoever triggers the split.
 */
export function splitEmbeddedMaterial(
  material: Material | Material[],
  sheet: ISheet,
  entry: MaterialRegistryEntry,
  args: {
    objectKey: string
    autoCreated: boolean
    extra?: Pick<
      SharedMaterialOptions,
      'uniforms' | 'uniformsGui' | 'textureTransforms'
    >
    additionalConfig?: Record<string, unknown>
  },
): ISheetObject {
  const host = entry.hostSheetObject
  if (!host) {
    throw new Error('Cannot split a material that has no host object.')
  }

  // The material's own uniforms move to the new object with the rest.
  releaseUniforms(sheetObjectId(host.sheet, host.address.objectKey))

  const hostOptions = entry.options ?? {}
  const options: SharedMaterialOptions = {
    ...hostOptions,
    uniforms:
      hostOptions.uniforms || args.extra?.uniforms
        ? {...hostOptions.uniforms, ...args.extra?.uniforms}
        : undefined,
    uniformsGui:
      hostOptions.uniformsGui || args.extra?.uniformsGui
        ? {...hostOptions.uniformsGui, ...args.extra?.uniformsGui}
        : undefined,
    textureTransforms:
      args.extra?.textureTransforms ?? hostOptions.textureTransforms,
  }

  const materialSheetObject = createSharedMaterialObject(material, sheet, {
    objectKey: args.objectKey,
    options,
    additionalConfig: args.additionalConfig,
    autoCreated: args.autoCreated,
    users: new Set([host]),
  })

  if (entry.binding) entry.binding.applyMaterial = undefined

  const hostConfig = entry.transformOnlyConfig ?? {}
  const pathDefaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const hostObject = getObject3DForSheetObject(host)
  const hostPathOptions = buildSheetObjectPathOptions(hostConfig, {
    transient: mergePropPathInputs(
      pathDefaults.transient,
      hostOptions.transient,
    ),
    static: mergePropPathInputs(pathDefaults.static, hostOptions.static),
    typeLabel: hostObject ? getObjectTypeLabel(hostObject) : undefined,
  })
  host.reconfigure(
    hostConfig as Parameters<ISheetObject['reconfigure']>[0],
    hostPathOptions,
  )
  mergeShowPropsOf(host, materialSheetObject)

  return materialSheetObject
}
