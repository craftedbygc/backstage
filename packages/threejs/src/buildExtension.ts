import {isRemoteEditorWindow} from '@unseenco/backstage'
import {
  isRemoteEditorOpen,
  onRemoteEditorOpenChange,
  getStudio,
  studioHasDivergedFromSavedState,
} from '@unseenco/backstage/studio'
import type {IExtension, ToolsetConfig} from '@unseenco/backstage/studio'
import {pointerToPrism} from '@unseenco/backstage/dataverse'
import {PerspectiveCamera} from 'three'
import type {Camera, Object3D, Scene} from 'three'
import type {ThreejsRenderer} from './types'
import {hdrFileEditor} from './hdrFileEditor'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {EXTENSION_ID} from './constants'
import {
  cameraHelperIcon,
  cameraIcon,
  linesHelperIcon,
  orbitIcon,
  transformControlsIcon,
} from './icons'
import {SceneLineHelperManager} from './lineHelpers'
import {LightHelperManager} from './lightHelpers'
import {CameraHelperManager} from './cameraHelpers'
import {
  createActiveSceneStateObject,
  createDevtoolsStateObject,
  createInitialDevtoolsStateFromCamera,
  detachDevtoolsSheetObjects,
  getDevtoolsObjectKey,
  persistActiveCameraName,
  persistActiveSceneName,
  persistCameraHelperEnabled,
  persistCameraProps,
  persistFogEnabled,
  persistLightHelpersEnabled,
  persistLinesHelperEnabled,
  persistIsolatedObject,
  persistOrbitEnabled,
  persistSelectionBoxEnabled,
  persistSnapEnabled,
  persistTransformControlsEnabled,
  persistTransformMode,
  persistTransformSpace,
  persistViewMode,
} from './persistence'
import type {
  DevtoolsState,
  DevtoolsStateObject,
  StudioLike,
} from './persistence'
import {setupSelectionSync} from './selectionSync'
import type {SelectionSync} from './selectionSync'
import {setupOutlineSceneVisibility} from './outlineSceneVisibility'
import {applyValuesOfScene} from './sceneWriters'
import {sceneHasDivergedFromSavedState} from './sceneSavedStateDivergence'
import {findObjectByPath, getObjectPath} from './objectPath'
import {onObjectRegistryChange} from './objectRegistry'
import {setupTransformControls} from './transformControlsSetup'
import type {
  TransformControlsSetup,
  TransformMode,
  TransformSpace,
} from './transformControlsSetup'
import {buildSceneCameraList, findCameraIndex} from './sceneCameras'
import type {
  CameraSwitcherLike,
  NamedCamera,
  SceneCameraEntry,
} from './sceneCameras'
import {computeOrbitStartPose} from './orbitPose'
import {
  createIsolation,
  createViewModeManager,
  frameObject,
  resolveSnapSteps,
} from './viewportTools'
import type {SnapSteps} from './viewportTools'
import {setupViewportShortcuts} from './viewportShortcuts'
import {renderWithCamera} from './renderWithCamera'
import {createOrbitFog} from './orbitFog'
import type {ViewMode} from './viewportTools'
import {
  buildCameraFlyout,
  buildGizmoTools,
  buildViewTools,
} from './toolbarTools'
import {setupPathEditing} from './pathEditing'
import type {PathEditing} from './pathEditing'
import {setupDockedCanvas} from './dockedCanvas'
import {createPointerEventsGuard} from './pointerEventsGuard'
import {
  SCENE_INSPECTOR_PANE_CLASS,
  createSceneInspectorPane,
} from './sceneInspectorPane'
import type {SceneInspectorPane} from './sceneInspectorPane'
import {CAMERA_VIEW_PANE_CLASS, createCameraViewPane} from './cameraViewPane'
import {setupObjectPicker} from './objectPicker'
import type {ObjectPicking} from './objectPicker'

export {EXTENSION_ID} from './constants'

interface SceneConfigBase {
  name?: string
  scene: Scene
  /**
   * Further cameras to switch between (the toolbar shows a camera menu when
   * there is more than one). `camera` is always included.
   */
  cameras?: SceneCameraEntry[]
}

/**
 * A scene and its camera. Give it a `camera`, a `cameraSwitcher` (from
 * `autoAddCameraSwitcher()`) or both.
 *
 * With a `cameraSwitcher` the camera menu gets a first entry, `Timeline`, that
 * follows the switcher's cuts, then the switcher's cameras (to preview one),
 * then `camera` and `cameras`.
 */
export type SceneConfig = SceneConfigBase &
  (
    | {
        /** The default camera. */
        camera: Camera
        cameraSwitcher?: CameraSwitcherLike
      }
    | {
        camera?: Camera
        cameraSwitcher: CameraSwitcherLike
      }
  )

export type SceneSwitchCallback = (name: string, scene: Scene) => void

export type OrbitModeSwitchCallback = (enabled: boolean) => void

export type CameraSwitchCallback = (
  name: string,
  camera: Camera,
  sceneName: string,
) => void

type NormalizedScene = {
  name: string
  scene: Scene
  cameras: NamedCamera[]
  cameraSwitcher?: CameraSwitcherLike
}

export interface ThreejsDevtoolsConfig {
  renderer: ThreejsRenderer
  studio: StudioLike
  scenes: SceneConfig[]
  /**
   * Called when the active scene changes (toolbar or persisted restore).
   * Registered before init restore, so it receives the initial restore event.
   * Prefer this over `onSceneSwitch()` when you need the load-time value.
   */
  onSceneSwitch?: SceneSwitchCallback
  /**
   * Called when orbit mode is toggled (toolbar or persisted restore).
   * Registered before init restore, so it receives the initial restore event.
   * Prefer this over `onOrbitModeSwitch()` when you need the load-time value.
   */
  onOrbitModeSwitch?: OrbitModeSwitchCallback
  /**
   * Called when a scene's active camera changes (toolbar, `switchCamera()` or
   * persisted restore). Registered before init restore like `onSceneSwitch`.
   */
  onCameraSwitch?: CameraSwitchCallback
  /** Initial default for the selection box (persisted per scene afterwards). Default true. */
  selectionBox?: boolean
  /**
   * Element that receives orbit, gizmo and picking pointer events instead of
   * the canvas, for pages where HTML sits above the canvas.
   */
  controlsElement?: HTMLElement
  /**
   * Fit the canvas to Studio's docked viewport when the app lays it out
   * against the whole window. Default true.
   */
  fitDockedCanvas?: boolean
  /** Called after the devtools resized the renderer to the docked viewport. */
  onViewportResize?: (size: {width: number; height: number}) => void
  /**
   * Viewport keys while the pointer is over the canvas in orbit mode: F frames
   * the selection, W/E/R pick the gizmo mode, Escape leaves isolation and then
   * clears the selection. Default true.
   */
  shortcuts?: boolean
  /**
   * Gizmo snap steps used by the toolbar's Snap toggle (hold Shift while
   * dragging to invert it). `rotate` is in degrees. Defaults: translate 0.5,
   * rotate 15, scale 0.1.
   */
  snap?: Partial<SnapSteps>
  /**
   * Show renderer stats (draw calls, triangles, memory) in the scene
   * inspector. Off by default: most apps have their own.
   */
  stats?: boolean
}

export interface ThreejsDevtools {
  extension: IExtension
  getCamera(): Camera
  isOrbitMode(): boolean
  update(): void
  dispose(): void
  onSceneSwitch(callback: SceneSwitchCallback): () => void
  onOrbitModeSwitch(callback: OrbitModeSwitchCallback): () => void
  onCameraSwitch(callback: CameraSwitchCallback): () => void
  /**
   * Switch the active scene by configured name or index.
   * No-op if already active, out of range, or the name is unknown.
   * Persists and notifies like a toolbar flyout click.
   */
  switchScene(nameOrIndex: string | number): void
  getActiveSceneName(): string
  /**
   * Switch the active scene's camera by name, index or camera. No-op when
   * unknown or already active. Persists and notifies like the toolbar menu.
   */
  switchCamera(nameOrIndexOrCamera: string | number | Camera): void
  getActiveCameraName(): string
  /** Move the orbit camera to fit `object` (default: the selection). Switches to orbit mode. */
  frame(object?: Object3D): void
  /** Show only `object` (and the lights) in orbit mode; null shows everything. */
  isolate(object: Object3D | null): void
  /**
   * Run `callback` with the camera to render with. In scene mode that is the
   * active scene camera. In orbit mode the scene camera is made to look
   * exactly like the orbit camera for the duration of the call and restored
   * afterwards (also when `callback` throws), so post-processing passes that
   * hold the scene camera (`RenderPass`, TSL `pass()`) need no changes:
   *
   * ```ts
   * devtools.render(() => composer.render())
   * ```
   *
   * Render synchronously: the camera is restored as soon as `callback`
   * returns, so a returned promise is not awaited. Nested calls just run.
   *
   * While the Camera view pane is open, `callback` can run twice in a frame:
   * once for the pane. So only render in it.
   */
  render<T>(callback: (camera: Camera) => T): T
}

type CameraMode = 'scene' | 'orbit'

function normalizeScenes(scenes: SceneConfig[]): NormalizedScene[] {
  if (!scenes || scenes.length === 0) {
    throw new Error(
      'buildExtension() requires a non-empty `scenes` array in its config.',
    )
  }

  const usedNames = new Set<string>()
  let unnamedSceneCount = 0

  return scenes.map((entry) => {
    let name = entry.name?.trim() || entry.scene.name.trim()

    if (!name) {
      unnamedSceneCount += 1
      name = unnamedSceneCount === 1 ? 'Scene' : `Scene ${unnamedSceneCount}`
    }

    while (usedNames.has(name)) {
      unnamedSceneCount += 1
      name = `Scene ${unnamedSceneCount}`
    }

    usedNames.add(name)

    return {
      name,
      scene: entry.scene,
      cameras: buildSceneCameraList(entry),
      cameraSwitcher: entry.cameraSwitcher,
    }
  })
}

export function buildExtension(config: ThreejsDevtoolsConfig): ThreejsDevtools {
  const {
    renderer,
    studio,
    scenes,
    onSceneSwitch,
    onOrbitModeSwitch,
    onCameraSwitch,
  } = config
  const normalizedScenes = normalizeScenes(scenes)
  const canvas = renderer.domElement
  const controlsElement = config.controlsElement ?? canvas

  let activeSceneIndex = 0
  const activeCameraIndexes = normalizedScenes.map(() => 0)
  let mode: CameraMode = 'scene'
  let cameraHelperEnabled = false
  let linesHelperEnabled = false
  let transformControlsEnabled = false
  let selectionBoxEnabled = config.selectionBox ?? true
  let lightHelpersEnabled = false
  let fogEnabled = false
  /** Inside `render()` in orbit mode, where the scene camera is posed as orbit. */
  let renderingAsOrbit = false
  let snapEnabled = false
  let transformMode: TransformMode = 'translate'
  let transformSpace: TransformSpace = 'world'
  /** Path of the isolated object. It may not be in the scene yet. */
  let isolatedPath = ''
  const shortcutsEnabled = config.shortcuts !== false
  const snapSteps = resolveSnapSteps(config.snap)
  let setToolbar: ((config: ToolsetConfig) => void) | null = null
  let pendingOrbitEnabled: boolean | undefined
  let hasRemoteEditorUserToggledOrbit = false
  let modeBeforeRemoteEditor: CameraMode | undefined
  const sceneSwitchListeners = new Set<SceneSwitchCallback>()
  const orbitModeSwitchListeners = new Set<OrbitModeSwitchCallback>()
  const cameraSwitchListeners = new Set<CameraSwitchCallback>()
  // Register config callbacks before any init restore so they receive the
  // first persisted orbit/scene apply (onValuesChange is immediate).
  if (onSceneSwitch) sceneSwitchListeners.add(onSceneSwitch)
  if (onOrbitModeSwitch) orbitModeSwitchListeners.add(onOrbitModeSwitch)
  if (onCameraSwitch) cameraSwitchListeners.add(onCameraSwitch)
  let selectionSync: SelectionSync | undefined
  let transformControls: TransformControlsSetup | undefined
  let pathEditing: PathEditing | undefined
  let objectPicking: ObjectPicking | undefined
  let outlineSceneVisibility:
    ReturnType<typeof setupOutlineSceneVisibility> | undefined
  let disposed = false

  const getActiveScene = () => normalizedScenes[activeSceneIndex]
  const getActiveCameraEntry = () =>
    getActiveScene().cameras[activeCameraIndexes[activeSceneIndex]]
  const getActiveSceneCamera = () => getActiveCameraEntry().camera
  const getActiveStateObj = () => sceneStateObjects[activeSceneIndex]
  /** The camera the app renders with: the orbit camera in orbit mode. */
  const getRenderCamera = (): Camera =>
    mode === 'orbit' ? orbitCamera : getActiveSceneCamera()

  const initialCamera = normalizedScenes[0].cameras[0].camera as Camera & {
    isPerspectiveCamera?: boolean
    isOrthographicCamera?: boolean
    fov?: number
    near?: number
    far?: number
    aspect?: number
  }
  const hasClipping =
    initialCamera.isPerspectiveCamera || initialCamera.isOrthographicCamera
  const canvasAspect = () =>
    canvas.clientWidth > 0 && canvas.clientHeight > 0
      ? canvas.clientWidth / canvas.clientHeight
      : (initialCamera.aspect ?? window.innerWidth / window.innerHeight)

  const orbitCamera = new PerspectiveCamera(
    initialCamera.isPerspectiveCamera ? initialCamera.fov : 60,
    canvasAspect(),
    hasClipping ? initialCamera.near : 0.1,
    hasClipping ? initialCamera.far : 1000,
  )
  const initialPose = computeOrbitStartPose(initialCamera)
  orbitCamera.position.copy(initialPose.position)
  orbitCamera.quaternion.copy(initialPose.quaternion)

  const controls = new OrbitControls(orbitCamera, controlsElement)
  controls.enabled = false
  controls.target.copy(initialPose.target)

  const pointerEventsGuard =
    controlsElement === canvas ? createPointerEventsGuard(canvas) : undefined

  const cameraHelpers = new CameraHelperManager()
  const lineHelperManagers = normalizedScenes.map(
    (entry) => new SceneLineHelperManager(entry.scene),
  )
  const lightHelpers = new LightHelperManager()
  const viewModes = createViewModeManager()
  const orbitFog = createOrbitFog({
    scenes: normalizedScenes.map((entry) => entry.scene),
    isHidden: (camera) =>
      !fogEnabled &&
      mode === 'orbit' &&
      (camera === orbitCamera || renderingAsOrbit),
  })
  /** What the devtools put in the scene. */
  const getHelperObjects = (): Object3D[] => [
    ...cameraHelpers.getHelpers(),
    ...lightHelpers.getHelpers(),
    ...(selectionSync?.getBoxHelpers() ?? []),
    ...(transformControls ? [transformControls.getHelperObject()] : []),
    ...(pathEditing?.getHelperObjects() ?? []),
    ...(objectPicking?.getHelperObjects() ?? []),
  ]
  const isolation = createIsolation({
    getOrbitCamera: () => orbitCamera,
    getSceneCamera: getActiveSceneCamera,
    getExtras: () => getHelperObjects(),
  })

  const syncCameraHelpers = () => {
    if (mode === 'orbit' && cameraHelperEnabled) {
      cameraHelpers.show(
        getActiveScene().scene,
        getActiveScene().cameras.map((entry) => entry.camera),
      )
    } else {
      cameraHelpers.hide()
    }
  }

  /** Helpers exist only while wanted, so nothing is built when the helper is off. */
  const syncLineHelpers = (forceRebuild = false) => {
    lineHelperManagers.forEach((manager, index) => {
      const wanted =
        mode === 'orbit' && linesHelperEnabled && index === activeSceneIndex
      if (!wanted) {
        manager.clear()
        return
      }
      if (forceRebuild || !manager.hasHelpers()) manager.rebuild()
      manager.setVisible(true)
    })
  }

  const syncLightHelpers = () => {
    if (mode === 'orbit' && lightHelpersEnabled) {
      lightHelpers.rebuild(
        getActiveScene().scene,
        orbitCamera.position.distanceTo(controls.target),
      )
    } else {
      lightHelpers.clear()
    }
  }

  const syncViewMode = () => {
    viewModes.sync(mode === 'orbit' ? getActiveScene().scene : null)
  }

  const sceneStateObjects: DevtoolsStateObject[] = normalizedScenes.map(
    (entry) =>
      createDevtoolsStateObject(
        studio,
        getDevtoolsObjectKey(entry.name),
        createInitialDevtoolsStateFromCamera(entry.cameras[0].camera, {
          selectionBoxEnabled,
        }),
      ),
  )
  const sceneStates: Array<DevtoolsState | undefined> = normalizedScenes.map(
    () => undefined,
  )
  const activeSceneStateObj = createActiveSceneStateObject(
    studio,
    normalizedScenes[0].name,
  )

  const shouldPersistDevtoolsState = () => !isRemoteEditorWindow()

  // --- Orbit camera size -------------------------------------------------

  let lastOrbitWidth = 0
  let lastOrbitHeight = 0

  const syncOrbitCameraAspect = (force = false) => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width <= 0 || height <= 0) return
    if (!force && width === lastOrbitWidth && height === lastOrbitHeight) {
      return
    }
    lastOrbitWidth = width
    lastOrbitHeight = height
    orbitCamera.aspect = width / height
    orbitCamera.updateProjectionMatrix()
  }

  const syncOrbitCameraFromSceneCamera = (camera: Camera) => {
    const pose = computeOrbitStartPose(camera)
    orbitCamera.position.copy(pose.position)
    orbitCamera.quaternion.copy(pose.quaternion)
    const clip = camera as Camera & {
      isPerspectiveCamera?: boolean
      isOrthographicCamera?: boolean
      near: number
      far: number
      fov: number
    }
    if (clip.isPerspectiveCamera || clip.isOrthographicCamera) {
      orbitCamera.near = clip.near
      orbitCamera.far = clip.far
    }
    if (clip.isPerspectiveCamera) orbitCamera.fov = clip.fov
    syncOrbitCameraAspect(true)
    orbitCamera.updateProjectionMatrix()
    controls.target.copy(pose.target)
  }

  const applyActiveSceneDevtoolsState = () => {
    const cachedState = sceneStates[activeSceneIndex]
    if (cachedState) {
      applyDevtoolsState(cachedState)
      return
    }

    syncOrbitCameraFromSceneCamera(getActiveSceneCamera())
    cameraHelperEnabled = true
    setOrbitModeLocal(false)
  }

  // --- Scenes ------------------------------------------------------------

  const notifySceneSwitch = () => {
    const activeScene = getActiveScene()
    for (const listener of sceneSwitchListeners) {
      listener(activeScene.name, activeScene.scene)
    }
    updateToolbarConfig()
  }

  const applySceneSwitchSideEffects = () => {
    clearIsolationLocal()

    if (isRemoteEditorWindow()) {
      applyActiveSceneDevtoolsState()
    } else if (isRemoteEditorOpen() || modeBeforeRemoteEditor !== undefined) {
      // Main window while the remote editor is open: switch the rendered scene
      // without changing local camera mode or orbit pose.
      transformControls?.refresh()
    } else {
      applyActiveSceneDevtoolsState()
    }

    // Everything below depends on activeSceneIndex as well as the enabled
    // flags, so always refresh after a scene switch even when flags are unchanged.
    applyValuesOfScene(getActiveScene().scene)
    syncCameraHelpers()
    syncLineHelpers(true)
    syncLightHelpers()
    syncViewMode()
    selectionSync?.refresh()
    pathEditing?.refresh()
    outlineSceneVisibility?.refresh()
    notifySceneSwitch()
  }

  const findSceneIndexByName = (sceneName: string) =>
    normalizedScenes.findIndex((entry) => entry.name === sceneName)

  const switchToScene = (index: number, source: 'user' | 'sync' = 'user') => {
    if (index < 0 || index >= normalizedScenes.length) return
    if (index === activeSceneIndex) return

    // Isolation ends with the scene being shown.
    if (source === 'user' && isolatedPath && shouldPersistDevtoolsState()) {
      persistIsolatedObject(studio, getActiveStateObj(), '')
    }

    activeSceneIndex = index

    if (source === 'user') {
      persistActiveSceneName(
        studio,
        activeSceneStateObj,
        normalizedScenes[index].name,
      )
    }

    applySceneSwitchSideEffects()
  }

  // --- Cameras -----------------------------------------------------------

  const setActiveCamera = (
    sceneIndex: number,
    cameraIndex: number,
    source: 'user' | 'sync',
  ) => {
    const entry = normalizedScenes[sceneIndex]
    if (cameraIndex < 0 || cameraIndex >= entry.cameras.length) return
    if (cameraIndex === activeCameraIndexes[sceneIndex]) return

    activeCameraIndexes[sceneIndex] = cameraIndex

    if (source === 'user') {
      persistActiveCameraName(
        studio,
        sceneStateObjects[sceneIndex],
        cameraIndex === 0 ? '' : entry.cameras[cameraIndex].name,
      )
    }

    if (sceneIndex !== activeSceneIndex) return
    transformControls?.refresh()
    pathEditing?.refresh()
    const {name, camera} = entry.cameras[cameraIndex]
    for (const listener of cameraSwitchListeners) {
      listener(name, camera, entry.name)
    }
    updateToolbarConfig()
  }

  /** Persisted names that no longer exist fall back to the default camera. */
  const applyCameraNameFromState = (
    sceneIndex: number,
    values: DevtoolsState,
  ) => {
    const found = values.activeCameraName
      ? findCameraIndex(
          normalizedScenes[sceneIndex].cameras,
          values.activeCameraName,
        )
      : 0
    setActiveCamera(sceneIndex, found < 0 ? 0 : found, 'sync')
  }

  // --- Frame / isolate ---------------------------------------------------

  const ensureOrbitMode = () => {
    if (mode !== 'orbit') setOrbitMode(true)
  }

  const frame = (object?: Object3D) => {
    const target = object ?? selectionSync?.getInspectedObject()
    if (!target) return
    ensureOrbitMode()
    frameObject(orbitCamera, controls, target)
    updateBackstageCameraProps()
  }

  const clearIsolationLocal = () => {
    isolation.clear()
    isolatedPath = ''
  }

  /** Isolates what `isolatedPath` names, once it's in the scene. */
  const syncIsolation = () => {
    const {scene} = getActiveScene()
    const object = isolatedPath ? findObjectByPath(scene, isolatedPath) : null
    if (object === isolation.getRoot()) return
    if (object) isolation.isolate(object, scene)
    else isolation.clear()
  }

  const isIsolated = () => isolation.isActive() || isolatedPath !== ''

  const isolate = (object: Object3D | null) => {
    const {scene} = getActiveScene()
    if (object === null) {
      clearIsolationLocal()
    } else {
      ensureOrbitMode()
      isolation.isolate(object, scene)
      isolatedPath = getObjectPath(scene, object) ?? ''
    }
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistIsolatedObject(studio, getActiveStateObj(), isolatedPath)
    }
  }

  // --- Toolbar -----------------------------------------------------------

  const updateToolbarConfig = () => {
    if (!setToolbar) return

    const toolbarConfig: ToolsetConfig = []

    if (normalizedScenes.length > 1) {
      toolbarConfig.push({
        type: 'Flyout',
        label: `Scene: ${getActiveScene().name}`,
        showUnsavedIndicator: studioHasDivergedFromSavedState(),
        items: normalizedScenes.map((entry, index) => ({
          label: entry.name,
          showUnsavedIndicator: sceneHasDivergedFromSavedState(entry.scene),
          onClick: () => {
            switchToScene(index)
          },
        })),
      })
    }

    const cameraFlyout = buildCameraFlyout({
      cameras: getActiveScene().cameras,
      activeIndex: activeCameraIndexes[activeSceneIndex],
      onSelect: (index) => setActiveCamera(activeSceneIndex, index, 'user'),
    })
    if (cameraFlyout) toolbarConfig.push(cameraFlyout)

    toolbarConfig.push({
      type: 'Switch',
      value: mode === 'orbit' ? 'orbit' : 'scene',
      onChange: (value) => {
        setOrbitMode(value === 'orbit')
      },
      options: [
        {
          value: 'scene',
          label: 'Scene camera',
          svgSource: cameraIcon,
        },
        {
          value: 'orbit',
          label: 'Orbit camera',
          svgSource: orbitIcon,
        },
      ],
    })

    if (mode === 'orbit') {
      toolbarConfig.push({
        type: 'Icon',
        svgSource: cameraHelperIcon,
        title: cameraHelperEnabled
          ? 'Hide scene camera helper'
          : 'Show scene camera helper',
        selected: cameraHelperEnabled,
        onClick: () => {
          setCameraHelperEnabled(!cameraHelperEnabled)
        },
      })

      toolbarConfig.push({
        type: 'Icon',
        svgSource: linesHelperIcon,
        title: linesHelperEnabled ? 'Hide scene lines' : 'Show scene lines',
        selected: linesHelperEnabled,
        onClick: () => {
          setLinesHelperEnabled(!linesHelperEnabled)
        },
      })

      toolbarConfig.push({
        type: 'Icon',
        svgSource: transformControlsIcon,
        title: transformControlsEnabled
          ? 'Hide transform controls'
          : 'Show transform controls',
        selected: transformControlsEnabled,
        onClick: () => {
          setTransformControlsEnabled(!transformControlsEnabled)
        },
      })

      if (transformControlsEnabled && transformControls?.hasSelectedObject()) {
        toolbarConfig.push(
          ...buildGizmoTools({
            mode: transformControls.getMode(),
            space: transformControls.getSpace(),
            snapEnabled,
            shortcuts: shortcutsEnabled,
            onMode: setTransformMode,
            onSpace: setTransformSpace,
            onToggleSnap: () => setSnapEnabled(!snapEnabled),
          }),
        )
      }

      toolbarConfig.push(
        ...buildViewTools({
          shortcuts: shortcutsEnabled,
          hasInspectedObject: !!selectionSync?.getInspectedObject(),
          isolated: isIsolated(),
          viewMode: viewModes.getMode(),
          selectionBoxEnabled,
          lightHelpersEnabled,
          onFrame: () => frame(),
          onToggleIsolate: () => {
            if (isIsolated()) {
              isolate(null)
              return
            }
            const target = selectionSync?.getInspectedObject()
            if (target) isolate(target)
          },
          fogEnabled,
          onToggleFog: () => setFogEnabled(!fogEnabled),
          onViewMode: setViewMode,
          onToggleSelectionBox: () =>
            setSelectionBoxEnabled(!selectionBoxEnabled),
          onToggleLightHelpers: () =>
            setLightHelpersEnabled(!lightHelpersEnabled),
        }),
      )
    }

    if (pathEditing) toolbarConfig.push(...pathEditing.getToolbar())

    toolbarConfig.push(
      {type: 'Pane', pane: CAMERA_VIEW_PANE_CLASS},
      {type: 'Pane', pane: SCENE_INSPECTOR_PANE_CLASS},
    )

    setToolbar(toolbarConfig)
  }

  const setLinesHelperEnabled = (enabled: boolean) => {
    linesHelperEnabled = enabled
    syncLineHelpers(true)
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistLinesHelperEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setTransformControlsEnabled = (enabled: boolean) => {
    transformControlsEnabled = enabled
    transformControls?.setEnabled(enabled)
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistTransformControlsEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setCameraHelperEnabled = (enabled: boolean) => {
    cameraHelperEnabled = enabled
    syncCameraHelpers()
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistCameraHelperEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setSelectionBoxEnabled = (enabled: boolean) => {
    selectionBoxEnabled = enabled
    selectionSync?.refresh()
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistSelectionBoxEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setLightHelpersEnabled = (enabled: boolean) => {
    lightHelpersEnabled = enabled
    syncLightHelpers()
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistLightHelpersEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setFogEnabled = (enabled: boolean) => {
    fogEnabled = enabled
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistFogEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setSnapEnabled = (enabled: boolean) => {
    snapEnabled = enabled
    transformControls?.setSnapEnabled(enabled)
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistSnapEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const setTransformMode = (next: TransformMode) => {
    transformMode = next
    transformControls?.setMode(next)
    if (shouldPersistDevtoolsState()) {
      persistTransformMode(studio, getActiveStateObj(), next)
    }
  }

  const setTransformSpace = (next: TransformSpace) => {
    transformSpace = next
    transformControls?.setSpace(next)
    if (shouldPersistDevtoolsState()) {
      persistTransformSpace(studio, getActiveStateObj(), next)
    }
  }

  const setViewMode = (next: ViewMode) => {
    viewModes.setMode(next)
    syncViewMode()
    updateToolbarConfig()
    if (shouldPersistDevtoolsState()) {
      persistViewMode(studio, getActiveStateObj(), next)
    }
  }

  // --- Orbit mode --------------------------------------------------------

  const notifyOrbitModeSwitch = (enabled: boolean) => {
    for (const listener of orbitModeSwitchListeners) {
      listener(enabled)
    }
  }

  const setOrbitModeLocal = (enabled: boolean) => {
    const nextMode: CameraMode = enabled ? 'orbit' : 'scene'
    const changed = mode !== nextMode
    mode = nextMode
    controls.enabled = enabled
    pointerEventsGuard?.sync(enabled)
    if (!enabled) clearIsolationLocal()
    if (enabled) {
      syncOrbitCameraAspect(true)
      orbitCamera.layers.mask = getActiveSceneCamera().layers.mask
    }
    syncCameraHelpers()
    syncLineHelpers()
    syncLightHelpers()
    syncViewMode()
    pathEditing?.refresh()
    updateToolbarConfig()
    selectionSync?.refresh()
    transformControls?.refresh()
    if (changed) {
      notifyOrbitModeSwitch(enabled)
    }
  }

  const shouldApplyOrbitModeFromState = (orbitEnabled: boolean) => {
    if (pendingOrbitEnabled !== undefined) return true
    return orbitEnabled !== (mode === 'orbit')
  }

  const applyCameraProps = (values: DevtoolsState) => {
    orbitCamera.position.copy(values.position)
    controls.target.copy(values.target)
  }

  const applyDevtoolsState = (values: DevtoolsState) => {
    if (
      pendingOrbitEnabled !== undefined &&
      values.orbitEnabled !== pendingOrbitEnabled
    ) {
      applyCameraProps(values)
      return
    }

    if (pendingOrbitEnabled !== undefined) {
      pendingOrbitEnabled = undefined
    }

    if (shouldApplyOrbitModeFromState(values.orbitEnabled)) {
      setOrbitModeLocal(values.orbitEnabled)
    }

    if (values.cameraHelperEnabled !== cameraHelperEnabled) {
      cameraHelperEnabled = values.cameraHelperEnabled
      syncCameraHelpers()
    }

    if (values.linesHelperEnabled !== linesHelperEnabled) {
      linesHelperEnabled = values.linesHelperEnabled
      syncLineHelpers(true)
    }

    if (values.transformControlsEnabled !== transformControlsEnabled) {
      transformControlsEnabled = values.transformControlsEnabled
      transformControls?.setEnabled(transformControlsEnabled)
    }

    if (values.selectionBoxEnabled !== selectionBoxEnabled) {
      selectionBoxEnabled = values.selectionBoxEnabled
      selectionSync?.refresh()
    }

    if (values.lightHelpersEnabled !== lightHelpersEnabled) {
      lightHelpersEnabled = values.lightHelpersEnabled
      syncLightHelpers()
    }

    fogEnabled = values.fogEnabled

    if (values.snapEnabled !== snapEnabled) {
      snapEnabled = values.snapEnabled
      transformControls?.setSnapEnabled(snapEnabled)
    }

    if (values.transformMode !== transformMode) {
      transformMode = values.transformMode
      transformControls?.setMode(transformMode)
    }

    if (values.transformSpace !== transformSpace) {
      transformSpace = values.transformSpace
      transformControls?.setSpace(transformSpace)
    }

    if (values.viewMode !== viewModes.getMode()) {
      viewModes.setMode(values.viewMode)
      syncViewMode()
    }

    const nextIsolatedPath = values.orbitEnabled ? values.isolatedObject : ''
    if (nextIsolatedPath !== isolatedPath) {
      isolatedPath = nextIsolatedPath
      syncIsolation()
    }

    applyCameraProps(values)
    updateToolbarConfig()
  }

  const applyRemoteEditorState = (values: DevtoolsState) => {
    applyCameraProps(values)
    fogEnabled = values.fogEnabled
    setOrbitModeLocal(true)
    cameraHelperEnabled = true
    syncCameraHelpers()
  }

  if (isRemoteEditorWindow()) {
    setOrbitModeLocal(true)
    cameraHelperEnabled = true
    syncCameraHelpers()
  }

  const unsubscribeFromState = sceneStateObjects.map((stateObj, index) =>
    stateObj.onValuesChange((values) => {
      sceneStates[index] = values

      applyCameraNameFromState(index, values)

      if (index !== activeSceneIndex) return

      if (isRemoteEditorWindow()) {
        if (!hasRemoteEditorUserToggledOrbit) {
          applyRemoteEditorState(values)
        }
        return
      }

      // While the remote editor is open (or closing), keep the main window's
      // camera mode stable. Disconnect sync can fire onValuesChange before the
      // remote-close handler runs.
      if (isRemoteEditorOpen() || modeBeforeRemoteEditor !== undefined) {
        return
      }

      applyDevtoolsState(values)
    }),
  )

  const unsubscribeFromActiveScene = activeSceneStateObj.onValuesChange(
    (values) => {
      const index = findSceneIndexByName(values.activeSceneName)
      switchToScene(index, 'sync')
    },
  )

  const unsubscribeFromRemoteEditor = onRemoteEditorOpenChange((isOpen) => {
    if (isRemoteEditorWindow()) return

    if (isOpen) {
      modeBeforeRemoteEditor = mode
      setOrbitModeLocal(false)
      return
    }

    if (modeBeforeRemoteEditor !== undefined) {
      setOrbitMode(modeBeforeRemoteEditor === 'orbit')
      modeBeforeRemoteEditor = undefined
    }
  })

  const setOrbitMode = (enabled: boolean) => {
    if (isRemoteEditorWindow()) {
      hasRemoteEditorUserToggledOrbit = true
    } else if (shouldPersistDevtoolsState()) {
      pendingOrbitEnabled = enabled
    }
    setOrbitModeLocal(enabled)
    if (shouldPersistDevtoolsState()) {
      persistOrbitEnabled(studio, getActiveStateObj(), enabled)
    }
  }

  const updateBackstageCameraProps = () => {
    if (mode !== 'orbit' || !shouldPersistDevtoolsState()) return
    persistCameraProps(studio, getActiveStateObj(), orbitCamera, controls)
  }

  // The orbit aspect follows the canvas's own size (it needn't be full-window).
  const onWindowResize = () => syncOrbitCameraAspect()
  let resizeObserver: ResizeObserver | undefined
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(onWindowResize)
    resizeObserver.observe(canvas)
  } else {
    window.addEventListener('resize', onWindowResize)
  }
  syncOrbitCameraAspect()
  controls.addEventListener('end', updateBackstageCameraProps)

  const isGizmoActive = () =>
    (transformControls?.isGizmoActive() ?? false) ||
    (pathEditing?.isGizmoActive() ?? false)

  selectionSync = setupSelectionSync({
    studio,
    renderer,
    controlsElement,
    getActiveScene: () => getActiveScene().scene,
    getCamera: getRenderCamera,
    isOrbitMode: () => mode === 'orbit',
    getFocusPoint: () => controls.target,
    isGizmoActive,
    isSelectionBoxEnabled: () => selectionBoxEnabled,
  })
  const unsubscribeFromInspected = selectionSync.onInspectedObjectChange(() =>
    updateToolbarConfig(),
  )
  const inspectorSelection = selectionSync
  const sceneInspector: SceneInspectorPane = createSceneInspectorPane({
    studio,
    renderer,
    getScene: () => getActiveScene().scene,
    getCamera: getRenderCamera,
    stats: config.stats ?? false,
    selection: inspectorSelection,
    frame: (object) => frame(object),
    isolate,
    getIsolatedObject: () => isolation.getRoot(),
  })

  const cameraView = createCameraViewPane({
    studio,
    renderer,
    getScene: () => getActiveScene().scene,
    getCameras: () => getActiveScene().cameras,
    getActiveCamera: getActiveSceneCamera,
    isSceneView: () => mode === 'scene',
    asVisitorsSeeIt(draw) {
      const hidden = [
        ...getHelperObjects(),
        ...lineHelperManagers[activeSceneIndex].getHelpers(),
      ].filter((object) => object.visible)
      const showViewMode = viewModes.suspend()
      for (const object of hidden) object.visible = false
      try {
        draw()
      } finally {
        for (const object of hidden) object.visible = true
        showViewMode()
      }
    },
  })

  outlineSceneVisibility = setupOutlineSceneVisibility({
    studio,
    getScenes: () => normalizedScenes.map((entry) => entry.scene),
    getActiveScene: () => getActiveScene().scene,
  })

  transformControls = setupTransformControls({
    studio,
    renderer,
    controlsElement,
    getActiveScene: () => getActiveScene().scene,
    getCamera: getRenderCamera,
    isOrbitMode: () => mode === 'orbit',
    setOrbitControlsEnabled: (enabled) => {
      controls.enabled = mode === 'orbit' && enabled
    },
    onToolbarUpdateNeeded: updateToolbarConfig,
    snapSteps,
  })
  if (snapEnabled) transformControls.setSnapEnabled(true)
  transformControls.setMode(transformMode)
  transformControls.setSpace(transformSpace)

  pathEditing = setupPathEditing({
    studio,
    canvas,
    element: controlsElement,
    getActiveScene: () => getActiveScene().scene,
    getCamera: getRenderCamera,
    getSceneCamera: getActiveSceneCamera,
    isOrbitMode: () => mode === 'orbit',
    setOrbitControlsEnabled: (enabled) => {
      controls.enabled = mode === 'orbit' && enabled
    },
    onToolbarUpdateNeeded: updateToolbarConfig,
  })

  objectPicking = setupObjectPicker({
    canvas,
    getActiveScene: () => getActiveScene().scene,
    getCamera: getRenderCamera,
  })

  // Following the timeline: a cut changes the scene camera without anyone
  // choosing it, so refresh what depends on it. Nothing is persisted.
  const unsubscribeFromCameraSwitchers = normalizedScenes.map((entry, index) =>
    entry.cameraSwitcher?.onChange((camera) => {
      if (index !== activeSceneIndex || activeCameraIndexes[index] !== 0) return
      transformControls?.refresh()
      for (const listener of cameraSwitchListeners) {
        listener(entry.cameras[0].name, camera, entry.name)
      }
      updateToolbarConfig()
    }),
  )

  const escapeViewport = () => {
    if (isIsolated()) {
      isolate(null)
      return true
    }
    if (!selectionSync?.getInspectedObject()) return false
    selectionSync.setInspectedObject(null)
    return true
  }
  const viewportShortcuts = shortcutsEnabled
    ? setupViewportShortcuts({
        target: controlsElement,
        isEnabled: () => studio.keyboardShortcutsEnabled !== false,
        isOrbitMode: () => mode === 'orbit',
        isGizmoActive,
        onFrame: () => {
          if (!selectionSync?.getInspectedObject()) return false
          frame()
          return true
        },
        onTransformMode: (next) => {
          if (!transformControlsEnabled) setTransformControlsEnabled(true)
          setTransformMode(next)
        },
        onEscape: escapeViewport,
      })
    : undefined

  const unsubscribeFromRegistry = onObjectRegistryChange(syncLightHelpers)

  const disposeDockedCanvas =
    config.fitDockedCanvas === false
      ? undefined
      : setupDockedCanvas({
          studio,
          renderer,
          controlsElement: config.controlsElement,
          getCameras: () =>
            normalizedScenes.flatMap((entry) =>
              entry.cameras.map((c) => c.camera),
            ),
          onViewportResize: config.onViewportResize,
        })

  const extension: IExtension = {
    id: EXTENSION_ID,
    panes: [cameraView.definition, sceneInspector.definition],
    propEditors: [hdrFileEditor],
    toolbars: {
      global(set) {
        setToolbar = set
        updateToolbarConfig()

        // Only the scene flyout's unsaved dots need these.
        const unsubscribers: Array<(() => void) | undefined> = []
        if (normalizedScenes.length > 1) {
          const studioInstance = getStudio()
          if (studioInstance) {
            unsubscribers.push(
              pointerToPrism(studioInstance.atomP.historic).onChange(
                studioInstance.ticker,
                updateToolbarConfig,
              ),
              pointerToPrism(studioInstance.atomP.ahistoric).onChange(
                studioInstance.ticker,
                updateToolbarConfig,
              ),
            )
          }
          unsubscribers.push(onObjectRegistryChange(updateToolbarConfig))
        }

        return () => {
          for (const unsubscribe of unsubscribers) unsubscribe?.()
          setToolbar = null
        }
      },
    },
  }

  return {
    extension,
    getCamera: getRenderCamera,
    isOrbitMode() {
      return mode === 'orbit'
    },
    update() {
      orbitFog.restore()
      if (mode === 'orbit') {
        controls.update()
        // The object may load after the state that names it.
        if (isolatedPath && !isolation.isActive()) syncIsolation()
        if (!isolation.isActive()) {
          orbitCamera.layers.mask = getActiveSceneCamera().layers.mask
        }
        cameraHelpers.update()
        lightHelpers.update()
        lineHelperManagers[activeSceneIndex].update()
        pathEditing?.update()
      }
      selectionSync?.update()
      if (mode === 'orbit') isolation.refresh()
      sceneInspector.update()
      cameraView.update()
    },
    onSceneSwitch(callback) {
      sceneSwitchListeners.add(callback)
      return () => {
        sceneSwitchListeners.delete(callback)
      }
    },
    onOrbitModeSwitch(callback) {
      orbitModeSwitchListeners.add(callback)
      return () => {
        orbitModeSwitchListeners.delete(callback)
      }
    },
    onCameraSwitch(callback) {
      cameraSwitchListeners.add(callback)
      return () => {
        cameraSwitchListeners.delete(callback)
      }
    },
    switchScene(nameOrIndex) {
      const index =
        typeof nameOrIndex === 'number'
          ? Number.isInteger(nameOrIndex)
            ? nameOrIndex
            : -1
          : findSceneIndexByName(nameOrIndex)
      switchToScene(index, 'user')
    },
    getActiveSceneName() {
      return getActiveScene().name
    },
    switchCamera(target) {
      const index = findCameraIndex(getActiveScene().cameras, target)
      setActiveCamera(activeSceneIndex, index, 'user')
    },
    getActiveCameraName() {
      return getActiveCameraEntry().name
    },
    frame,
    isolate,
    render(callback) {
      const sceneCamera = getActiveSceneCamera()
      // The pane is drawing, with the camera it wants
      if (cameraView.isDrawing()) return callback(sceneCamera)
      return cameraView.render(
        () => {
          const nested = renderingAsOrbit
          renderingAsOrbit = mode === 'orbit'
          try {
            return renderWithCamera(
              sceneCamera,
              mode === 'orbit' ? orbitCamera : null,
              callback,
            )
          } finally {
            renderingAsOrbit = nested
          }
        },
        (camera) => {
          renderWithCamera(
            sceneCamera,
            camera === sceneCamera ? null : camera,
            callback,
          )
        },
      )
    },
    dispose() {
      if (disposed) return
      disposed = true

      // Leave orbit mode first so getCamera() returns the scene camera.
      const wasOrbit = mode === 'orbit'
      mode = 'scene'
      controls.enabled = false
      isolation.clear()
      viewModes.dispose()
      orbitFog.dispose()
      sceneInspector.dispose()
      cameraView.dispose()
      if (wasOrbit) notifyOrbitModeSwitch(false)

      for (const unsubscribe of unsubscribeFromState) {
        unsubscribe()
      }
      unsubscribeFromActiveScene()
      unsubscribeFromRemoteEditor()
      unsubscribeFromInspected()
      unsubscribeFromRegistry()
      for (const unsubscribe of unsubscribeFromCameraSwitchers) unsubscribe?.()
      viewportShortcuts?.dispose()
      disposeDockedCanvas?.()
      resizeObserver?.disconnect()
      window.removeEventListener('resize', onWindowResize)
      controls.removeEventListener('end', updateBackstageCameraProps)
      controls.dispose()
      pointerEventsGuard?.restore()
      setToolbar?.([])
      setToolbar = null
      cameraHelpers.dispose()
      lightHelpers.clear()
      for (const manager of lineHelperManagers) {
        manager.dispose()
      }
      selectionSync?.dispose()
      outlineSceneVisibility?.dispose()
      transformControls?.dispose()
      pathEditing?.dispose()
      objectPicking?.dispose()
      detachDevtoolsSheetObjects(
        studio,
        normalizedScenes.map((entry) => entry.name),
      )
      sceneSwitchListeners.clear()
      orbitModeSwitchListeners.clear()
      cameraSwitchListeners.clear()
    },
  }
}
