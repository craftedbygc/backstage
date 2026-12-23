import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {Box3, BoxHelper, Raycaster, Vector2, Vector3} from 'three'
import type {Camera, Object3D, Scene} from 'three'
import type {ThreejsRenderer} from './types'
import {
  excludeFromMaterialOverride,
  isUnderHelperObject,
  markDevtoolsObject,
} from './debugObjects'
import {
  getObject3DForSheetObject,
  getSheetObjectForObject3D,
  isRegisteredObject,
  resolveRegisteredAncestor,
} from './objectRegistry'
import {collectPickHits} from './picking'
import type {StudioLike} from './persistence'

const POINTER_DRAG_THRESHOLD_PX = 3
/** Side of the box shown for objects without bounds, as a fraction of camera distance. */
const EMPTY_BOX_SIZE_FRACTION = 0.03

const _box = new Box3()
const _center = new Vector3()
const _cameraPosition = new Vector3()

/**
 * BoxHelper.update() no-ops when Box3.setFromObject() is empty, leaving a
 * degenerate (invisible) wireframe. Use a cube at the object's world position,
 * sized relative to its distance from the camera so it reads at any scale.
 */
function applyEmptyObjectBox(
  boxHelper: BoxHelper,
  object3d: Object3D,
  camera: Camera,
): void {
  _box.setFromObject(object3d)
  if (!_box.isEmpty()) return

  object3d.getWorldPosition(_center)
  camera.getWorldPosition(_cameraPosition)
  const half = Math.max(
    (_cameraPosition.distanceTo(_center) * EMPTY_BOX_SIZE_FRACTION) / 2,
    1e-6,
  )

  // Corner order matches three.js BoxHelper.update()
  const {x, y, z} = _center
  const corners = [
    [x + half, y + half, z + half],
    [x - half, y + half, z + half],
    [x - half, y - half, z + half],
    [x + half, y - half, z + half],
    [x + half, y + half, z - half],
    [x - half, y + half, z - half],
    [x - half, y - half, z - half],
    [x + half, y - half, z - half],
  ]
  const position = boxHelper.geometry.attributes.position
  const array = position.array as Float32Array
  corners.forEach((corner, index) => array.set(corner, index * 3))
  position.needsUpdate = true
  boxHelper.geometry.computeBoundingSphere()
}

/**
 * A click is a primary-button pointerdown/pointerup pair on the same element
 * with the same pointerId that moved less than the drag threshold.
 */
export type PointerLike = {
  clientX: number
  clientY: number
  button: number
  pointerId: number
  target: EventTarget | null
}

export function createClickTracker(threshold = POINTER_DRAG_THRESHOLD_PX) {
  let down: PointerLike | null = null
  return {
    down(event: PointerLike) {
      // Read the fields out: they are prototype getters on real events, so
      // spreading the event copies nothing.
      const {clientX, clientY, button, pointerId, target} = event
      down = button === 0 ? {clientX, clientY, button, pointerId, target} : null
    },
    /** True when `event` completes a click; clears the tracked press. */
    up(event: PointerLike): boolean {
      const start = down
      down = null
      if (!start || event.button !== 0) return false
      if (event.pointerId !== start.pointerId) return false
      if (event.target !== start.target) return false
      const dx = event.clientX - start.clientX
      const dy = event.clientY - start.clientY
      return dx * dx + dy * dy <= threshold * threshold
    },
  }
}

export type SelectionSyncConfig = {
  studio: StudioLike
  renderer: ThreejsRenderer
  /** Receives picking pointer events instead of the canvas. */
  controlsElement?: HTMLElement
  getActiveScene: () => Scene
  getCamera: () => Camera
  isOrbitMode: () => boolean
  /** Point the user is looking at (orbit target); sizes line/point pick thresholds. */
  getFocusPoint?: () => Vector3
  /** True while the transform gizmo is being pressed, so its clicks don't select. */
  isGizmoActive?: () => boolean
  isSelectionBoxEnabled?: () => boolean
}

export type SelectionSync = {
  refresh: () => void
  update: () => void
  dispose: () => void
  /**
   * Show the selection box on any object in the active scene. Registered
   * objects go through `studio.setSelection`; others clear the Studio
   * selection and are shown locally. Null clears both.
   */
  setInspectedObject: (object: Object3D | null) => void
  getInspectedObject: () => Object3D | null
  onInspectedObjectChange: (
    callback: (object: Object3D | null) => void,
  ) => () => void
  /** The selection box, so isolation can keep it on the isolate layer. */
  getBoxHelper: () => Object3D | null
}

function isSheetObject(item: ISheetObject | ISheet): item is ISheetObject {
  return (
    typeof item === 'object' &&
    item !== null &&
    'type' in item &&
    item.type === 'Backstage_SheetObject_PublicAPI'
  )
}

function isInScene(object: Object3D, scene: Object3D): boolean {
  let current: Object3D | null = object
  while (current) {
    if (current === scene) return true
    current = current.parent
  }
  return false
}

export function setupSelectionSync(config: SelectionSyncConfig): SelectionSync {
  const {
    studio,
    renderer,
    getActiveScene,
    getCamera,
    isOrbitMode,
    getFocusPoint,
    isGizmoActive,
    isSelectionBoxEnabled = () => true,
  } = config
  const domElement = renderer.domElement
  const eventTarget = config.controlsElement ?? domElement

  let boxHelper: BoxHelper | null = null
  let helperScene: Scene | null = null
  let inspected: Object3D | null = null
  let settingSelection = false
  const inspectedListeners = new Set<(object: Object3D | null) => void>()
  const raycaster = new Raycaster()
  const clicks = createClickTracker()

  const clearBoxHelper = () => {
    if (boxHelper && helperScene) {
      helperScene.remove(boxHelper)
      boxHelper.dispose()
    }
    boxHelper = null
    helperScene = null
  }

  const showBoxHelperForObject = (object3d: Object3D) => {
    const scene = getActiveScene()
    if (boxHelper && boxHelper.object === object3d && helperScene === scene) {
      return
    }
    clearBoxHelper()

    boxHelper = new BoxHelper(object3d)
    markDevtoolsObject(boxHelper)
    excludeFromMaterialOverride(boxHelper)
    scene.add(boxHelper)
    helperScene = scene
    boxHelper.update()
    applyEmptyObjectBox(boxHelper, object3d, getCamera())
  }

  const syncBox = () => {
    if (
      inspected &&
      isOrbitMode() &&
      isSelectionBoxEnabled() &&
      isInScene(inspected, getActiveScene())
    ) {
      showBoxHelperForObject(inspected)
    } else {
      clearBoxHelper()
    }
  }

  const setInspected = (next: Object3D | null) => {
    if (inspected === next) return
    inspected = next
    for (const listener of [...inspectedListeners]) listener(next)
  }

  const findSelectedObject = (
    selection: Array<ISheetObject | ISheet>,
  ): Object3D | null => {
    const activeScene = getActiveScene()
    for (const sheetObject of selection.filter(isSheetObject)) {
      const object3d = getObject3DForSheetObject(sheetObject)
      if (object3d && isInScene(object3d, activeScene)) return object3d
    }
    return null
  }

  const onSelectionChange = (selection: Array<ISheetObject | ISheet>) => {
    // Studio reports a change after the fact, so the empty selection made for an
    // unregistered object arrives once that object is already shown: keep it.
    const isLocal = inspected && !getSheetObjectForObject3D(inspected)
    if (!settingSelection && !(isLocal && selection.length === 0)) {
      setInspected(findSelectedObject(selection))
    }
    syncBox()
  }

  const setSelection = (selection: Array<ISheetObject | ISheet>) => {
    settingSelection = true
    try {
      studio.setSelection(selection)
    } finally {
      settingSelection = false
    }
  }

  const onPointerDown = (event: PointerEvent) => {
    clicks.down(event)
  }

  const onPointerUp = (event: PointerEvent) => {
    // TransformControls' own pointerup runs after this one, so its flag is still set.
    const onGizmo = isGizmoActive?.() === true
    if (!clicks.up(event) || !isOrbitMode() || onGizmo) return

    const rect = domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    const y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    const camera = getCamera()
    raycaster.setFromCamera(new Vector2(x, y), camera)
    camera.getWorldPosition(_cameraPosition)
    const focusDistance = getFocusPoint
      ? _cameraPosition.distanceTo(getFocusPoint())
      : _cameraPosition.length()

    const hits = collectPickHits({
      raycaster,
      scene: getActiveScene(),
      camera,
      viewportHeight: rect.height,
      focusDistance: focusDistance || 1,
      isRegistered: isRegisteredObject,
    })
    for (const hit of hits) {
      if (isUnderHelperObject(hit.object)) continue

      const resolved = resolveRegisteredAncestor(hit.object)
      if (resolved) {
        studio.setSelection([resolved.sheetObject])
        setInspected(resolved.object3d)
        syncBox()
        return
      }
    }
    // A click on empty space keeps the selection (Escape clears it).
  }

  const unsubscribeFromSelection = studio.onSelectionChange(onSelectionChange)

  eventTarget.addEventListener('pointerdown', onPointerDown)
  eventTarget.addEventListener('pointerup', onPointerUp)

  onSelectionChange(studio.selection)

  return {
    refresh() {
      // Re-derive from Studio's selection unless a local-only object is shown
      // and still belongs to the active scene.
      const local =
        inspected &&
        !getSheetObjectForObject3D(inspected) &&
        isInScene(inspected, getActiveScene())
      if (!local) setInspected(findSelectedObject(studio.selection))
      syncBox()
    },
    update() {
      if (!isOrbitMode()) {
        clearBoxHelper()
        return
      }
      syncBox()
      if (boxHelper) {
        boxHelper.update()
        applyEmptyObjectBox(boxHelper, boxHelper.object, getCamera())
      }
    },
    setInspectedObject(object) {
      if (object === null) {
        setSelection([])
        setInspected(null)
      } else if (!isInScene(object, getActiveScene())) {
        return
      } else {
        const sheetObject = getSheetObjectForObject3D(object)
        if (sheetObject) {
          studio.setSelection([sheetObject])
        } else {
          setSelection([])
        }
        setInspected(object)
      }
      syncBox()
    },
    getInspectedObject: () => inspected,
    onInspectedObjectChange(callback) {
      inspectedListeners.add(callback)
      return () => {
        inspectedListeners.delete(callback)
      }
    },
    getBoxHelper: () => boxHelper,
    dispose() {
      unsubscribeFromSelection()
      eventTarget.removeEventListener('pointerdown', onPointerDown)
      eventTarget.removeEventListener('pointerup', onPointerUp)
      clearBoxHelper()
      inspectedListeners.clear()
    },
  }
}
