import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import type {Camera, Object3D, Scene} from 'three'
import type {ThreejsRenderer} from './types'
import {
  getObject3DForSheetObject,
  getSheetObjectForObject3D,
} from './objectRegistry'
import {
  createObjectTransformScrub,
  sheetObjectHasTransformProps,
} from './persistObjectTransform'
import type {ObjectTransformScrub} from './persistObjectTransform'
import type {StudioLike} from './persistence'
import {excludeFromMaterialOverride, markDevtoolsObject} from './debugObjects'
import {computeSnap} from './viewportTools'
import type {SnapSteps} from './viewportTools'

export type TransformMode = 'translate' | 'rotate' | 'scale'
export type TransformSpace = 'world' | 'local'

export type TransformControlsSetupConfig = {
  studio: StudioLike
  renderer: ThreejsRenderer
  /** Element that receives the gizmo's pointer events (defaults to the canvas). */
  controlsElement?: HTMLElement
  getActiveScene: () => Scene
  getCamera: () => Camera
  isOrbitMode: () => boolean
  setOrbitControlsEnabled: (enabled: boolean) => void
  onToolbarUpdateNeeded: () => void
  /** Snap steps (degrees for rotation); snapping starts off. */
  snapSteps: SnapSteps
}

export type TransformControlsSetup = {
  getMode: () => TransformMode
  setMode: (mode: TransformMode) => void
  getSpace: () => TransformSpace
  setSpace: (space: TransformSpace) => void
  isEnabled: () => boolean
  setEnabled: (enabled: boolean) => void
  isSnapEnabled: () => boolean
  /** Snap to the configured steps; holding Shift while dragging inverts this. */
  setSnapEnabled: (enabled: boolean) => void
  hasSelectedObject: () => boolean
  /** True between the gizmo's mouseDown and mouseUp (pointerup order: selectionSync fires first). */
  isGizmoActive: () => boolean
  /** The Object3D added to the scene for the gizmo. */
  getHelperObject: () => Object3D
  refresh: () => void
  dispose: () => void
}

function isSheetObject(item: ISheetObject | ISheet): item is ISheetObject {
  return (
    typeof item === 'object' &&
    item !== null &&
    'type' in item &&
    item.type === 'Backstage_SheetObject_PublicAPI'
  )
}

function getSelectedTransformableObject(
  studio: StudioLike,
  activeScene: Scene,
): {object3d: Object3D; sheetObject: ISheetObject} | undefined {
  // With several selected, the gizmo is on the last one that has a transform.
  const sheetObjects = studio.selection.filter(isSheetObject).reverse()

  for (const sheetObject of sheetObjects) {
    if (!sheetObjectHasTransformProps(sheetObject)) continue

    const object3d = getObject3DForSheetObject(sheetObject)
    if (!object3d) continue

    let current: Object3D | null = object3d
    while (current) {
      if (current === activeScene) {
        return {object3d, sheetObject}
      }
      current = current.parent
    }
  }

  return undefined
}

function getAttachedTransformTarget(
  transformControls: TransformControls,
  studio: StudioLike,
): {object3d: Object3D; sheetObject: ISheetObject} | undefined {
  const attached = transformControls.object
  if (!attached) return undefined

  // On several sheets, the one that is selected.
  const selected = studio.selection
    .filter(isSheetObject)
    .find((item) => getObject3DForSheetObject(item) === attached)
  if (selected) return {object3d: attached, sheetObject: selected}

  const sheetObject = getSheetObjectForObject3D(attached)
  if (!sheetObject) return undefined

  return {object3d: attached, sheetObject}
}

export function setupTransformControls(
  config: TransformControlsSetupConfig,
): TransformControlsSetup {
  const {
    studio,
    renderer,
    controlsElement,
    getActiveScene,
    getCamera,
    isOrbitMode,
    setOrbitControlsEnabled,
    onToolbarUpdateNeeded,
    snapSteps,
  } = config

  let mode: TransformMode = 'translate'
  let space: TransformSpace = 'world'
  let enabled = false
  let hasSelection = false
  let snapEnabled = false
  let shiftHeld = false
  let transformControlsScene: Scene | null = null

  const transformScrub: ObjectTransformScrub =
    createObjectTransformScrub(studio)

  const transformControls = new TransformControls(
    getCamera(),
    controlsElement ?? renderer.domElement,
  )
  // `getHelper()` exists from r169; before that the controls are the Object3D.
  const transformControlsHelper: Object3D =
    typeof (transformControls as {getHelper?: unknown}).getHelper === 'function'
      ? transformControls.getHelper()
      : (transformControls as unknown as Object3D)
  markDevtoolsObject(transformControlsHelper)
  excludeFromMaterialOverride(transformControlsHelper)
  let gizmoActive = false
  transformControls.setMode(mode)
  transformControls.setSpace(space)

  const applySnap = () => {
    const snap = computeSnap(snapSteps, snapEnabled, shiftHeld)
    transformControls.setTranslationSnap(snap.translation)
    transformControls.setRotationSnap(snap.rotation)
    transformControls.setScaleSnap(snap.scale)
  }
  applySnap()

  const onShiftChange = (event: KeyboardEvent | PointerEvent) => {
    if (event.shiftKey === shiftHeld) return
    shiftHeld = event.shiftKey
    applySnap()
  }
  const onWindowBlur = () => {
    if (!shiftHeld) return
    shiftHeld = false
    applySnap()
  }
  const eventElement = controlsElement ?? renderer.domElement
  window.addEventListener('keydown', onShiftChange, true)
  window.addEventListener('keyup', onShiftChange, true)
  window.addEventListener('blur', onWindowBlur)
  // Shift may already be down when the drag starts (before any key event reached us).
  eventElement.addEventListener('pointerdown', onShiftChange, true)

  const syncTransformControlsScene = () => {
    const scene = getActiveScene()
    if (transformControlsScene === scene) return

    if (transformControlsScene) {
      transformControlsScene.remove(transformControlsHelper)
    }
    scene.add(transformControlsHelper)
    transformControlsScene = scene
  }

  const updateAttachment = () => {
    transformControls.camera = getCamera()

    if (!isOrbitMode() || !enabled) {
      transformControls.enabled = false
      transformControls.detach()
      hasSelection = false
      return
    }

    transformControls.enabled = true
    syncTransformControlsScene()

    const selected = getSelectedTransformableObject(studio, getActiveScene())
    if (selected) {
      transformControls.attach(selected.object3d)
      hasSelection = true
      return
    }

    transformControls.detach()
    hasSelection = false
  }

  const captureAttachedTransform = () => {
    const target = getAttachedTransformTarget(transformControls, studio)
    if (!target) return

    transformScrub.capture(target.sheetObject, target.object3d)
  }

  const onMouseDown = () => {
    gizmoActive = true
    setOrbitControlsEnabled(false)
    transformScrub.begin(transformControls.object)
  }

  const onObjectChange = () => {
    captureAttachedTransform()
  }

  const onMouseUp = () => {
    gizmoActive = false
    setOrbitControlsEnabled(true)
    captureAttachedTransform()
    transformScrub.end(true)
  }

  const onSelectionChange = () => {
    updateAttachment()
    onToolbarUpdateNeeded()
  }

  transformControls.addEventListener('mouseDown', onMouseDown)
  transformControls.addEventListener('objectChange', onObjectChange)
  transformControls.addEventListener('mouseUp', onMouseUp)

  const unsubscribeFromSelection = studio.onSelectionChange(onSelectionChange)

  updateAttachment()

  return {
    getMode: () => mode,
    setMode: (nextMode) => {
      mode = nextMode
      transformControls.setMode(nextMode)
      onToolbarUpdateNeeded()
    },
    getSpace: () => space,
    setSpace: (nextSpace) => {
      space = nextSpace
      transformControls.setSpace(nextSpace)
      onToolbarUpdateNeeded()
    },
    isEnabled: () => enabled,
    isSnapEnabled: () => snapEnabled,
    setSnapEnabled: (nextEnabled) => {
      snapEnabled = nextEnabled
      applySnap()
      onToolbarUpdateNeeded()
    },
    setEnabled: (nextEnabled) => {
      enabled = nextEnabled
      updateAttachment()
      onToolbarUpdateNeeded()
    },
    hasSelectedObject: () => hasSelection,
    isGizmoActive: () => gizmoActive,
    getHelperObject: () => transformControlsHelper,
    refresh: () => {
      updateAttachment()
      onToolbarUpdateNeeded()
    },
    dispose: () => {
      transformScrub.end(false)
      transformControls.removeEventListener('mouseDown', onMouseDown)
      transformControls.removeEventListener('objectChange', onObjectChange)
      transformControls.removeEventListener('mouseUp', onMouseUp)
      unsubscribeFromSelection()
      window.removeEventListener('keydown', onShiftChange, true)
      window.removeEventListener('keyup', onShiftChange, true)
      window.removeEventListener('blur', onWindowBlur)
      eventElement.removeEventListener('pointerdown', onShiftChange, true)

      if (transformControlsScene) {
        transformControlsScene.remove(transformControlsHelper)
        transformControlsScene = null
      }

      transformControls.dispose()
    },
  }
}
