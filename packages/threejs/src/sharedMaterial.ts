import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import {buildMaterialProps} from './buildMaterialProps'
import {getBackstageThreejsConfig, resolveAutoAddObjectOptions} from './config'
import type {SharedOption} from './config'
import {
  clearMaterialEntry,
  getMaterialEntries,
  getMaterialEntry,
  isNamedMaterial,
  mergeShowPropsOf,
  resolveSharedMaterialObjectKey,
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
import {buildFromOriginalValues, connectWriter} from './sceneWriters'
import {releaseUniforms} from './tslUniforms'

const usersOf = new WeakMap<ISheetObject, Set<ISheetObject>>()

const ownKeyOf = (sheetObject: ISheetObject): string =>
  sheetObject.address.objectKey

/** The key that the objects of one material share their values under. */
function findSharedKey(
  material: Material | Material[],
  entries: readonly MaterialRegistryEntry[],
): string {
  for (const {options, sheetObject} of entries) {
    const shared = options?.shared
    if (!shared) continue
    if (typeof shared === 'string') return shared
    return (typeof shared === 'object' && shared.key) || ownKeyOf(sheetObject)
  }
  return isNamedMaterial(material)
    ? resolveSharedMaterialObjectKey(material)
    : ownKeyOf(entries[0].sheetObject)
}

/**
 * A material used on several sheets is one thing, so its objects share their
 * values without being asked to. Projects can't share.
 */
function shareBetweenSheets(material: Material | Material[], sheet: ISheet) {
  const {projectId} = sheet.address
  const entries = getMaterialEntries(material).filter(
    ({options, sheetObject}) =>
      sheetObject.address.projectId === projectId && options?.shared !== false,
  )
  const sheetIds = new Set(entries.map((e) => e.sheetObject.address.sheetId))
  if (sheetIds.size < 2) return

  const sharedKey = findSharedKey(material, entries)
  for (const entry of entries) {
    if (entry.options?.shared === undefined) entry.setShared?.(sharedKey)
  }
}

/**
 * Passes the `shared` option of a mesh on to its material, unless the material
 * has one. The mesh's shared key is for the mesh: the material goes by its own.
 */
export function shareMaterialOfMesh(
  material: Material | Material[],
  sheet: ISheet,
  option: SharedOption | undefined,
): void {
  const entry = getMaterialEntry(material, sheet)
  if (option === undefined || !entry || entry.options?.shared !== undefined) {
    return
  }
  let shared: SharedOption = !!option
  if (typeof option === 'object') {
    const {local} = option
    const isAllLocal = Array.isArray(local) && local.includes('material')
    shared = isAllLocal ? false : {local}
  }
  entry.options = {...entry.options, shared}
  entry.setShared?.(shared)
  shareBetweenSheets(material, sheet)
}

/**
 * Gives a material an object of its own on every sheet that has it embedded in
 * a mesh, as it is now used on another sheet too.
 */
export function splitOnOtherSheets(
  material: Material | Material[],
  sheet: ISheet,
): void {
  for (const entry of getMaterialEntries(material, sheet)) {
    if (entry.mode !== 'embedded') continue
    splitEmbeddedMaterial(material, entry.sheetObject.sheet, entry, {
      objectKey: sharedMaterialKeyFor(material),
      autoCreated: true,
    })
  }
}

/** An unnamed material keeps the key it got first, which warned about it. */
export function sharedMaterialKeyFor(material: Material | Material[]): string {
  const existing = getMaterialEntries(material).find((e) => e.mode === 'shared')
  return existing && !isNamedMaterial(material)
    ? ownKeyOf(existing.sheetObject)
    : resolveSharedMaterialObjectKey(material)
}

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
  } = buildFromOriginalValues(material, () =>
    buildMaterialProps(material, {
      excludeMaterial: resolved.exclude.material,
      excludeUniforms: resolved.exclude.uniforms,
      includeMaterial: resolved.include.material,
      includeUniforms: resolved.include.uniforms,
      getAssetUrl: (asset) => sheet.project.getAssetUrl(asset),
      uniforms: options.uniforms,
      uniformsGui: options.uniformsGui,
      uniformsOwner,
      sameMaterialOwners: getMaterialEntries(material, sheet).map((e) =>
        sheetObjectId(e.sheetObject.sheet, ownKeyOf(e.sheetObject)),
      ),
      textureTransforms: resolved.textureTransforms,
    }),
  )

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
    shared: options.shared,
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    args.objectKey,
    config,
    pathOptions,
  )

  connectWriter(material, sheetObject, {
    config,
    write: (changes) => applyMaterial(material, changes),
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
    setShared(shared) {
      sheet.object(args.objectKey, config as Parameters<ISheet['object']>[1], {
        ...pathOptions,
        shared: buildSheetObjectPathOptions(config, {shared})?.shared,
        reconfigure: true,
      })
    },
  })
  shareBetweenSheets(material, sheet)

  sheetObject.onDetach(() => {
    releaseUniforms(uniformsOwner)
    const entry = getMaterialEntry(material, sheet)
    if (entry?.sheetObject !== sheetObject) return
    clearMaterialEntry(material, sheet)
    for (const user of entry.users ?? []) {
      if (!user.sheet.getObjects().includes(user)) continue
      const shown = user.getShowPropsOf()
      if (!shown.includes(sheetObject)) continue
      user.showPropsOf(shown.filter((o) => o !== sheetObject))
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
      'uniforms' | 'uniformsGui' | 'textureTransforms' | 'shared'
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
    shared: args.extra?.shared,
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
  shareMaterialOfMesh(material, sheet, hostOptions.shared)

  return materialSheetObject
}
