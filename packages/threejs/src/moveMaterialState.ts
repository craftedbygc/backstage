import type {Material, Mesh, Object3D} from 'three'
import {isNamedMaterial, SHARED_MATERIALS_NAMESPACE} from './materialRegistry'

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Object key → name of its material, for every mesh under `root`. */
function readMaterialNames(root: Object3D): Record<string, string> {
  const names: Record<string, string> = {}
  root.traverse((object) => {
    const material = (object as Mesh).material as
      Material | Material[] | undefined
    if (!object.name.trim() || !material || !isNamedMaterial(material)) return
    const named = Array.isArray(material)
      ? material.find((entry) => entry.name.trim())!
      : material
    names[object.name.trim()] = named.name.trim()
  })
  return names
}

/** Moves `byObject[from].material` to `byObject[to].material`; `to`'s own values win. */
function moveOverrides(byObject: unknown, from: string, to: string): void {
  if (!isRecord(byObject) || !isRecord(byObject[from])) return
  const {material, ...rest} = byObject[from] as Json
  if (material === undefined) return
  const target = isRecord(byObject[to]) ? (byObject[to] as Json) : {}
  byObject[to] = {material, ...target}
  if (Object.keys(rest).length > 0) byObject[from] = rest
  else delete byObject[from]
}

/** The same for keyframes: tracks whose prop path starts with `material`. */
function moveTracks(tracksByObject: unknown, from: string, to: string): void {
  if (!isRecord(tracksByObject)) return
  const source = tracksByObject[from]
  if (!isRecord(source) || !isRecord(source.trackIdByPropPath)) return

  const sourceIds = source.trackIdByPropPath
  const sourceData = isRecord(source.trackData) ? source.trackData : {}
  for (const [path, trackId] of Object.entries(sourceIds)) {
    if ((JSON.parse(path) as unknown[])[0] !== 'material') continue

    if (!isRecord(tracksByObject[to])) {
      tracksByObject[to] = {trackIdByPropPath: {}, trackData: {}}
    }
    const target = tracksByObject[to] as Json
    const targetIds = (target.trackIdByPropPath ??= {}) as Json
    const targetData = (target.trackData ??= {}) as Json
    const id = String(trackId)
    if (!(path in targetIds)) {
      targetIds[path] = trackId
      const track = sourceData[id]
      targetData[id] =
        isRecord(track) && typeof track.__debugName === 'string'
          ? {...track, __debugName: `${to}:${path}`}
          : track
    }
    delete sourceIds[path]
    delete sourceData[id]
  }
  if (Object.keys(sourceIds).length === 0) delete tracksByObject[from]
}

/** An object only has its own values in a variant that lists it. */
function addToVariants(sheetsById: unknown, from: string, to: string): void {
  if (!isRecord(sheetsById)) return
  for (const sheet of Object.values(sheetsById)) {
    const byVariant = isRecord(sheet) ? sheet.variantObjectOverrides : undefined
    if (!isRecord(byVariant)) continue
    for (const keys of Object.values(byVariant)) {
      if (!Array.isArray(keys)) continue
      if (keys.includes(from) && !keys.includes(to)) keys.push(to)
    }
  }
}

/** Every `byObject` / `tracksByObject` map in a sheet, whatever variant holds it. */
function visit(node: unknown, move: (key: string, map: unknown) => void): void {
  if (!isRecord(node)) return
  for (const [key, value] of Object.entries(node)) {
    if (key === 'byObject' || key === 'tracksByObject') move(key, value)
    else visit(value, move)
  }
}

/**
 * Moves material values and keyframes saved under a mesh to the material's own
 * object, for a project that turns on
 * `configureBackstageThreejs({materials: 'separate'})`. Returns a new state;
 * the given one is left alone. Moving twice changes nothing.
 *
 * @param state - Exported project state (`state.json`)
 * @param materials - The scene or model, whose meshes have their names as
 * object keys; or the material's name by object key, for any other keys
 *
 * @example
 * ```ts
 * // Once: export from Studio afterwards, then remove this again.
 * const project = getProject('Shop', {state: moveMaterialState(state, scene)})
 * ```
 */
export function moveMaterialState<T extends object>(
  state: T,
  materials: Object3D | Record<string, string>,
): T {
  const names =
    (materials as Object3D).isObject3D === true
      ? readMaterialNames(materials as Object3D)
      : (materials as Record<string, string>)

  const result = clone(state)
  const {sheetsById} = result as {sheetsById?: unknown}
  for (const [objectKey, name] of Object.entries(names)) {
    const to = `${SHARED_MATERIALS_NAMESPACE} / ${name}`
    addToVariants(sheetsById, objectKey, to)
    visit(sheetsById, (kind, map) => {
      if (kind === 'byObject') moveOverrides(map, objectKey, to)
      else moveTracks(map, objectKey, to)
    })
  }
  return result
}
