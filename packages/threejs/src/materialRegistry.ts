import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import type {MaterialApplier} from './buildMaterialProps'
import type {ExcludeInput, PropPathInput, SharedOption} from './config'
import {detachSheetObjectIfAttached} from './detachAutoAdded'
import {sheetKeyOf} from './objectRegistry'
import type {UniformGuiMap, UniformMap} from './uniformProps'

/**
 * Shared across the runtime and `/extension` bundles via `globalThis`.
 */
const REGISTRY_KEY = '__unseenco_backstage_threejs_materialRegistry__'

/**
 * The options a material was first registered with. Kept on the registry entry
 * so splitting the material into its own object later uses them.
 */
export type SharedMaterialOptions = {
  exclude?: ExcludeInput
  include?: ExcludeInput
  transient?: PropPathInput
  static?: PropPathInput
  uniforms?: UniformMap
  uniformsGui?: UniformGuiMap
  textureTransforms?: boolean
  /** Undefined: shared with the material's other sheets, once it has any. */
  shared?: SharedOption
}

export type MaterialBinding = {
  applyMaterial?: MaterialApplier
}

export type MaterialRegistryEntry = {
  /** Material sheet object when shared; host mesh sheet object when embedded. */
  sheetObject: ISheetObject
  mode: 'embedded' | 'shared'
  /** Options of the first registration, used when the material is split off. */
  options?: SharedMaterialOptions
  /** Mesh that still embeds material props (embedded mode only). */
  hostSheetObject?: ISheetObject
  /** Mutable binding so split can clear the host material applier. */
  binding?: MaterialBinding
  /** Transform-only config used when stripping material from the host. */
  transformOnlyConfig?: Record<string, unknown>
  /** Shared mode: mesh sheet objects that show this material's props. */
  users?: Set<ISheetObject>
  /**
   * Shared mode: created by the `autoAddObject` auto-split rather than an
   * explicit `autoAddMaterial` call, so it is detached with its last user.
   */
  autoCreated?: boolean
  /** Shared mode: sets the `shared` option of the material's object. */
  setShared?: (shared: SharedOption) => void
}

type MaterialRegistryMaps = {
  /** One entry per sheet that a material is used on, by {@link sheetKeyOf}. */
  byMaterial: WeakMap<object, Map<string, MaterialRegistryEntry>>
}

function getMaps(): MaterialRegistryMaps {
  const store = globalThis as typeof globalThis & {
    [REGISTRY_KEY]?: MaterialRegistryMaps
  }
  let maps = store[REGISTRY_KEY]
  if (!maps) {
    maps = {
      byMaterial: new WeakMap(),
    }
    store[REGISTRY_KEY] = maps
  }
  return maps
}

/** Registry key: Material instance, or Material[] by array reference. */
export function getMaterialRegistryKey(
  material: Material | Material[],
): object {
  return material
}

/** The material's entry on one sheet. */
export function getMaterialEntry(
  material: Material | Material[],
  sheet: ISheet,
): MaterialRegistryEntry | undefined {
  return getMaps()
    .byMaterial.get(getMaterialRegistryKey(material))
    ?.get(sheetKeyOf(sheet))
}

/** The material's entries on every sheet, or on every sheet but one. */
export function getMaterialEntries(
  material: Material | Material[],
  exceptOn?: ISheet,
): MaterialRegistryEntry[] {
  const bySheet = getMaps().byMaterial.get(getMaterialRegistryKey(material))
  const except = exceptOn && sheetKeyOf(exceptOn)
  return [...(bySheet ?? [])]
    .filter(([sheetKey]) => sheetKey !== except)
    .map(([, entry]) => entry)
}

export function setMaterialEntry(
  material: Material | Material[],
  entry: MaterialRegistryEntry,
): void {
  const {byMaterial} = getMaps()
  const key = getMaterialRegistryKey(material)
  let bySheet = byMaterial.get(key)
  if (!bySheet) {
    bySheet = new Map()
    byMaterial.set(key, bySheet)
  }
  bySheet.set(sheetKeyOf(entry.sheetObject.sheet), entry)
}

export function clearMaterialEntry(
  material: Material | Material[],
  sheet: ISheet,
): void {
  getMaps()
    .byMaterial.get(getMaterialRegistryKey(material))
    ?.delete(sheetKeyOf(sheet))
}

/**
 * Called when a mesh sheet object that used `material` is detached. Clears an
 * embedded entry, or drops the mesh from a shared entry's users and detaches
 * an auto-created shared material object once it has none left.
 */
export function releaseMaterialUser(
  material: Material | Material[],
  user: ISheetObject,
): void {
  const entry = getMaterialEntry(material, user.sheet)
  if (!entry) return

  if (entry.mode === 'embedded') {
    if (entry.hostSheetObject === user) clearMaterialEntry(material, user.sheet)
    return
  }

  if (!entry.users?.delete(user)) return
  if (entry.autoCreated && entry.users.size === 0) {
    detachSheetObjectIfAttached(entry.sheetObject)
  }
}

export const SHARED_MATERIALS_NAMESPACE = 'Shared Materials'

export function resolveSharedMaterialObjectKey(
  material: Material | Material[],
): string {
  const name = resolveMaterialDisplayName(material)
  if (name) {
    return `${SHARED_MATERIALS_NAMESPACE} / ${name}`
  }

  const uuid = Array.isArray(material)
    ? (material[0]?.uuid?.slice(0, 8) ?? 'unknown')
    : material.uuid.slice(0, 8)

  console.warn(
    `[backstage-threejs] A material used by multiple objects has no name. ` +
      `Name the material (material.name = '...') so Backstage can persist stable state for it. ` +
      `Using temporary key "${SHARED_MATERIALS_NAMESPACE} / Material (${uuid})" for this session.`,
  )

  return `${SHARED_MATERIALS_NAMESPACE} / Material (${uuid})`
}

export function isNamedMaterial(material: Material | Material[]): boolean {
  return resolveMaterialDisplayName(material) !== undefined
}

function resolveMaterialDisplayName(
  material: Material | Material[],
): string | undefined {
  if (Array.isArray(material)) {
    const named = material.find((entry) => entry.name.trim())
    return named?.name.trim()
  }
  const name = material.name.trim()
  return name || undefined
}

export function mergeShowPropsOf(
  host: ISheetObject,
  source: ISheetObject,
): void {
  // Instances of a sheet have one list, and it can't mix their objects.
  const sheetKey = sheetKeyOf(source.sheet)
  const current = host
    .getShowPropsOf()
    .filter((o) => sheetKeyOf(o.sheet) === sheetKey)
  if (current.includes(source)) return
  host.showPropsOf([...current, source])
}
