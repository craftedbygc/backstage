import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {Object3D} from 'three'
import {Scene} from 'three'
import {
  changesBetween,
  createChangeTracker,
  mergeChanges,
  untouchedChanges,
} from './changedValues'
import type {Values} from './changedValues'
import {
  getObject3DForSheetObject,
  getRegistryVersion,
  getSheetObjectsForObject3D,
  setCurrentSheetObject,
  sheetKeyOf,
} from './objectRegistry'

/**
 * When a mesh, camera, material, … is registered on several sheets, each sheet
 * has its own values for it. Only the sheets of the scene being rendered write
 * theirs. Which scene that is comes from `Scene.onBeforeRender`, so it works
 * the same with and without Studio, and with two scenes in one frame.
 *
 * Sheets in the same scene all write, and the last change wins. So does
 * everything until it is clear which scene a sheet belongs to.
 */

type Writer = {
  sheetObject: ISheetObject
  /** The values its props had when it was registered. */
  defaults: Values
  write: (changes: Values) => void
  /** The latest values, whether or not they were written. */
  last?: Values
  /** Another sheet's scene is being rendered. */
  isMuted: boolean
}

type Target = {
  writers: Writer[]
  /** What Backstage last wrote. Only kept while several sheets write to it. */
  written?: Values
}

type Store = {
  targets: WeakMap<object, Target>
  /** The targets that several sheets write to. */
  contested: Set<object>
  isHookInstalled: boolean
  scene?: Scene
  registryVersion: number
  checkedAt: number
  scenesBySheet: Map<string, Set<Scene>>
}

/** On `globalThis`: the runtime and `/extension` are separate bundles. */
const STORE_KEY = '__unseenco_backstage_threejs_sceneWriters__'

function getStore(): Store {
  const holder = globalThis as typeof globalThis & {[STORE_KEY]?: Store}
  return (holder[STORE_KEY] ??= {
    targets: new WeakMap(),
    contested: new Set(),
    isHookInstalled: false,
    registryVersion: -1,
    checkedAt: 0,
    scenesBySheet: new Map(),
  })
}

/** An object that moves to another scene is noticed after this long. */
const RECHECK_AFTER_MS = 500

const isObject3D = (target: object): target is Object3D =>
  (target as {isObject3D?: boolean}).isObject3D === true

function isInScene(object: Object3D, scene: Scene): boolean {
  let current: Object3D | null = object
  while (current) {
    if (current === scene) return true
    current = current.parent
  }
  return false
}

function countSheets(sheetObjects: readonly ISheetObject[]): number {
  return new Set(sheetObjects.map((o) => sheetKeyOf(o.sheet))).size
}

/** The scenes with an object that only this sheet has. */
function findScenesOfSheet(sheet: ISheet): Set<Scene> {
  const scenes = new Set<Scene>()
  for (const sheetObject of sheet.getObjects()) {
    let current: Object3D | null | undefined =
      getObject3DForSheetObject(sheetObject)
    if (!current || countSheets(getSheetObjectsForObject3D(current)) > 1) {
      continue
    }
    for (; current; current = current.parent) {
      if ((current as Scene).isScene) scenes.add(current as Scene)
    }
  }
  return scenes
}

function scenesOfSheet(sheet: ISheet): Set<Scene> {
  const {scenesBySheet} = getStore()
  const key = sheetKeyOf(sheet)
  let scenes = scenesBySheet.get(key)
  if (!scenes) {
    scenes = findScenesOfSheet(sheet)
    scenesBySheet.set(key, scenes)
  }
  return scenes
}

/** Whether what is known about sheets and scenes is still up to date. */
function refreshScenes(): boolean {
  const store = getStore()
  const now = performance.now()
  const registryVersion = getRegistryVersion()
  if (
    store.registryVersion === registryVersion &&
    now - store.checkedAt < RECHECK_AFTER_MS
  ) {
    return true
  }
  store.registryVersion = registryVersion
  store.checkedAt = now
  store.scenesBySheet.clear()
  return false
}

/**
 * Which of a target's sheet objects count in a scene: those on a sheet that
 * has other objects there. Undefined when that can't be told.
 */
function pickForScene(
  target: object,
  sheetObjects: readonly ISheetObject[],
  scene: Scene,
): ISheetObject[] | undefined {
  const inScene = sheetObjects.filter((o) => scenesOfSheet(o.sheet).has(scene))
  if (inScene.length > 0) return inScene
  // By elimination: the other sheets belong to other scenes.
  if (isObject3D(target) && isInScene(target, scene)) {
    const unknown = sheetObjects.filter(
      (o) => scenesOfSheet(o.sheet).size === 0,
    )
    if (unknown.length > 0) return unknown
  }
  return undefined
}

/** The sheet objects of a Three.js object that count in a scene. */
export function getSheetObjectsInScene(
  object: Object3D,
  scene: Scene,
): readonly ISheetObject[] {
  const sheetObjects = getSheetObjectsForObject3D(object)
  if (countSheets(sheetObjects) < 2) return sheetObjects
  refreshScenes()
  return pickForScene(object, sheetObjects, scene) ?? sheetObjects
}

function writeToTarget(key: object, changes: Values, writer: Writer) {
  const target = getStore().targets.get(key)
  if (target?.written) target.written = mergeChanges(target.written, changes)
  writer.write(changes)
}

/** Gives the targets of several sheets the values they have in this scene. */
export function applyValuesOfScene(scene: Scene): void {
  const store = getStore()
  if (store.contested.size === 0) return
  if (refreshScenes() && store.scene === scene) return
  store.scene = scene

  for (const key of store.contested) {
    const {writers} = store.targets.get(key)!
    const picked = pickForScene(
      key,
      writers.map((w) => w.sheetObject),
      scene,
    )
    if (!picked) continue

    let hasWritten = false
    for (const writer of writers) {
      const wasMuted = writer.isMuted
      writer.isMuted = !picked.includes(writer.sheetObject)
      if (writer.isMuted || !writer.last) continue
      if (!wasMuted && picked.length > 1) continue
      const {written} = store.targets.get(key)!
      const changes = changesBetween(written ?? {}, writer.last)
      if (!changes) continue
      writeToTarget(key, changes, writer)
      hasWritten = true
    }

    if (isObject3D(key)) {
      setCurrentSheetObject(key, picked)
      // three has updated this frame's matrices by now.
      if (hasWritten) key.updateMatrixWorld()
    }
  }
}

function installHook() {
  const store = getStore()
  if (store.isHookInstalled) return
  store.isHookInstalled = true
  const original = Scene.prototype.onBeforeRender
  Scene.prototype.onBeforeRender = function (this: Scene, ...args) {
    applyValuesOfScene(this)
    original.apply(this, args)
  }
}

function updateContested(key: object, target: Target) {
  const store = getStore()
  const {contested} = store
  // Look again at which sheets are in the scene.
  store.registryVersion = -1
  if (countSheets(target.writers.map((w) => w.sheetObject)) > 1) {
    target.written ??= target.writers[0].last ?? {}
    contested.add(key)
    installHook()
    return
  }
  contested.delete(key)
  for (const writer of target.writers) {
    const changes =
      writer.isMuted && changesBetween(target.written ?? {}, writer.last ?? {})
    if (changes) writer.write(changes)
    writer.isMuted = false
  }
  target.written = undefined
}

const defaultsOf = (config: Record<string, unknown>): Values =>
  types.compound(config as Parameters<typeof types.compound>[0])
    .default as Values

/**
 * Writes a sheet object's values to `key` (an `Object3D`, a material, a
 * renderer, …) whenever they change, unless another scene is showing.
 */
export function connectWriter(
  key: object,
  sheetObject: ISheetObject,
  options: {
    config: Record<string, unknown>
    /** Which of the object's values this writes. Default: all. */
    select?: (values: Values) => Values
    write: (changes: Values) => void
  },
): void {
  const {targets} = getStore()
  let target = targets.get(key)
  if (!target) {
    target = {writers: []}
    targets.set(key, target)
  }
  const writer: Writer = {
    sheetObject,
    defaults: defaultsOf(options.config),
    write: options.write,
    isMuted: false,
  }
  target.writers.push(writer)
  updateContested(key, target)

  const pickChanges = createChangeTracker()
  const unsubscribe = sheetObject.onValuesChange((allValues) => {
    const values =
      options.select?.(allValues as Values) ?? (allValues as Values)
    const isFirst = !writer.last
    writer.last = values
    const ownChanges = pickChanges(values)
    if (writer.isMuted) return
    const written = targets.get(key)?.written
    const changes =
      isFirst && written ? changesBetween(written, values) : ownChanges
    if (changes) writeToTarget(key, changes, writer)
  })

  sheetObject.onDetach(() => {
    unsubscribe()
    const current = targets.get(key)
    if (!current) return
    current.writers = current.writers.filter((w) => w !== writer)
    if (current.writers.length === 0) {
      targets.delete(key)
      getStore().contested.delete(key)
    } else {
      updateContested(key, current)
    }
  })
}

/**
 * Prop defaults are read from the target. If another sheet has written its
 * saved values to it, this puts the original ones back while `build` reads
 * them. Values the app has changed since are left alone.
 */
export function buildFromOriginalValues<
  Built extends {config?: Record<string, unknown>},
>(key: object, build: () => Built): Built {
  const built = build()
  const target = getStore().targets.get(key)
  const first = target?.writers[0]
  const written = target?.written ?? first?.last
  if (!first || !written || !built.config) return built

  const current = defaultsOf(built.config)
  const toOriginal = untouchedChanges(
    changesBetween(written, first.defaults),
    written,
    current,
  )
  if (!toOriginal) return built
  first.write(toOriginal)
  try {
    return build()
  } finally {
    const back = untouchedChanges(
      changesBetween(first.defaults, written),
      written,
      current,
    )
    if (back) first.write(back)
  }
}
