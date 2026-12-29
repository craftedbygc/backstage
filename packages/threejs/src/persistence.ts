import {types} from '@unseenco/backstage'
import type {
  ISheet,
  ISheetObject,
  UnknownShorthandCompoundProps,
} from '@unseenco/backstage'
import type {Object3D, PerspectiveCamera} from 'three'
import type {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {DEVTOOLS_SHEET_ID} from './constants'
import {computeOrbitStartPose} from './orbitPose'
import type {TransformMode, TransformSpace} from './transformControlsSetup'
import {VIEW_MODE_LABELS} from './viewportTools'
import type {ViewMode} from './viewportTools'

export type DevtoolsState = {
  orbitEnabled: boolean
  cameraHelperEnabled: boolean
  linesHelperEnabled: boolean
  transformControlsEnabled: boolean
  /** Show the yellow box around the selected object (orbit mode). */
  selectionBoxEnabled: boolean
  lightHelpersEnabled: boolean
  /** Show the scene's fog to the orbit camera. */
  fogEnabled: boolean
  /** Snap the transform gizmo to the configured steps. */
  snapEnabled: boolean
  transformMode: TransformMode
  transformSpace: TransformSpace
  viewMode: ViewMode
  /** Path of the object shown on its own (see `getObjectPath`), or ''. */
  isolatedObject: string
  /** Name of the active camera in this scene; '' is the scene's default camera. */
  activeCameraName: string
  position: {x: number; y: number; z: number}
  target: {x: number; y: number; z: number}
}

export type ActiveSceneState = {
  activeSceneName: string
}

export interface StudioTransactionAPI {
  set(pointer: unknown, value: unknown): void
}

export interface StudioScrubLike {
  capture(fn: (api: StudioTransactionAPI) => void): void
  commit(): void
  discard(): void
}

export interface StudioLike {
  readonly keyboardShortcutsEnabled?: boolean
  getStudioProject(): {
    sheet(
      sheetId: string,
      opts?: {visible?: boolean},
    ): {
      object(
        objectKey: string,
        props: UnknownShorthandCompoundProps,
        opts?: {visible?: boolean; reconfigure?: boolean},
      ): ISheetObject
      detachObject(objectKey: string): void
    }
  }
  transaction(
    fn: (api: StudioTransactionAPI) => void,
    opts?: {undoable?: boolean},
  ): void
  scrub(): StudioScrubLike
  ui: {
    readonly isDocked: boolean
    readonly dockedViewport: {
      top: number
      left: number
      width: number
      height: number
    } | null
    onDockedResize(
      listener: (
        viewport: {
          top: number
          left: number
          width: number
          height: number
        } | null,
      ) => void,
    ): () => void
    /** Missing on older Studio versions. */
    fitDockedCanvas?(
      canvas: HTMLCanvasElement,
      options?: {
        overlay?: HTMLElement
        onResize?: (size: {width: number; height: number}) => void
      },
    ): () => void
  }
  setSelection(selection: Array<ISheetObject | ISheet>): void
  onSelectionChange(
    fn: (selection: Array<ISheetObject | ISheet>) => void,
  ): () => void
  readonly selection: Array<ISheetObject | ISheet>
}

export interface DevtoolsStateObject {
  readonly props: {
    orbitEnabled: unknown
    cameraHelperEnabled: unknown
    linesHelperEnabled: unknown
    transformControlsEnabled: unknown
    selectionBoxEnabled: unknown
    lightHelpersEnabled: unknown
    fogEnabled: unknown
    snapEnabled: unknown
    transformMode: unknown
    transformSpace: unknown
    viewMode: unknown
    isolatedObject: unknown
    activeCameraName: unknown
    position: {
      x: unknown
      y: unknown
      z: unknown
    }
    target: {
      x: unknown
      y: unknown
      z: unknown
    }
  }
  onValuesChange(fn: (values: DevtoolsState) => void): () => void
}

export interface ActiveSceneStateObject {
  readonly props: {
    activeSceneName: unknown
  }
  onValuesChange(fn: (values: ActiveSceneState) => void): () => void
}

export const ACTIVE_SCENE_OBJECT_KEY = 'Devtools: ActiveScene'

export function getDevtoolsObjectKey(sceneName: string): string {
  return `Devtools: ${sceneName}`
}

export function createDevtoolsStateObject(
  studio: StudioLike,
  objectKey: string,
  initialState: DevtoolsState,
): DevtoolsStateObject {
  const sheet = studio.getStudioProject().sheet(DEVTOOLS_SHEET_ID, {
    visible: false,
  })
  return sheet.object(
    objectKey,
    {
      orbitEnabled: types.boolean(initialState.orbitEnabled),
      cameraHelperEnabled: types.boolean(initialState.cameraHelperEnabled),
      linesHelperEnabled: types.boolean(initialState.linesHelperEnabled),
      transformControlsEnabled: types.boolean(
        initialState.transformControlsEnabled,
      ),
      selectionBoxEnabled: types.boolean(initialState.selectionBoxEnabled),
      lightHelpersEnabled: types.boolean(initialState.lightHelpersEnabled),
      fogEnabled: types.boolean(initialState.fogEnabled),
      snapEnabled: types.boolean(initialState.snapEnabled),
      transformMode: types.stringLiteral(initialState.transformMode, {
        translate: 'Translate',
        rotate: 'Rotate',
        scale: 'Scale',
      }),
      transformSpace: types.stringLiteral(initialState.transformSpace, {
        world: 'World',
        local: 'Local',
      }),
      viewMode: types.stringLiteral(initialState.viewMode, VIEW_MODE_LABELS),
      isolatedObject: types.string(initialState.isolatedObject),
      activeCameraName: types.string(initialState.activeCameraName),
      position: types.compound({
        x: initialState.position.x,
        y: initialState.position.y,
        z: initialState.position.z,
      }),
      target: types.compound({
        x: initialState.target.x,
        y: initialState.target.y,
        z: initialState.target.z,
      }),
    },
    // Building the devtools again (hot reload) must not throw.
    {visible: false, reconfigure: true},
  ) as unknown as DevtoolsStateObject
}

export function createInitialDevtoolsStateFromCamera(
  camera: Object3D,
  options: {selectionBoxEnabled?: boolean} = {},
): DevtoolsState {
  const {position, target} = computeOrbitStartPose(camera)
  return {
    orbitEnabled: false,
    cameraHelperEnabled: true,
    linesHelperEnabled: false,
    transformControlsEnabled: false,
    selectionBoxEnabled: options.selectionBoxEnabled ?? true,
    lightHelpersEnabled: false,
    fogEnabled: false,
    snapEnabled: false,
    transformMode: 'translate',
    transformSpace: 'world',
    viewMode: 'shaded',
    isolatedObject: '',
    activeCameraName: '',
    position: {x: position.x, y: position.y, z: position.z},
    target: {x: target.x, y: target.y, z: target.z},
  }
}

export function createActiveSceneStateObject(
  studio: StudioLike,
  initialSceneName: string,
): ActiveSceneStateObject {
  const sheet = studio.getStudioProject().sheet(DEVTOOLS_SHEET_ID, {
    visible: false,
  })
  return sheet.object(
    ACTIVE_SCENE_OBJECT_KEY,
    {
      activeSceneName: types.string(initialSceneName),
    },
    // Building the devtools again (hot reload) must not throw.
    {visible: false, reconfigure: true},
  ) as unknown as ActiveSceneStateObject
}

/** Detach all extension sheet objects from the Studio project (e.g. on dispose). */
export function detachDevtoolsSheetObjects(
  studio: StudioLike,
  sceneNames: string[],
): void {
  const sheet = studio.getStudioProject().sheet(DEVTOOLS_SHEET_ID, {
    visible: false,
  })
  for (const sceneName of sceneNames) {
    sheet.detachObject(getDevtoolsObjectKey(sceneName))
  }
  sheet.detachObject(ACTIVE_SCENE_OBJECT_KEY)
}

export function persistActiveSceneName(
  studio: StudioLike,
  stateObj: ActiveSceneStateObject,
  sceneName: string,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.activeSceneName, sceneName)
    },
    {undoable: false},
  )
}

export function persistCameraProps(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  orbitCamera: PerspectiveCamera,
  controls: OrbitControls,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.position.x, orbitCamera.position.x)
      set(stateObj.props.position.y, orbitCamera.position.y)
      set(stateObj.props.position.z, orbitCamera.position.z)
      set(stateObj.props.target.x, controls.target.x)
      set(stateObj.props.target.y, controls.target.y)
      set(stateObj.props.target.z, controls.target.z)
    },
    {undoable: false},
  )
}

export function persistOrbitEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  orbitEnabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.orbitEnabled, orbitEnabled)
      // Isolation ends with orbit mode.
      if (!orbitEnabled) set(stateObj.props.isolatedObject, '')
    },
    {undoable: false},
  )
}

export function persistCameraHelperEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  cameraHelperEnabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.cameraHelperEnabled, cameraHelperEnabled)
    },
    {undoable: false},
  )
}

export function persistLinesHelperEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  linesHelperEnabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.linesHelperEnabled, linesHelperEnabled)
    },
    {undoable: false},
  )
}

export function persistTransformControlsEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  transformControlsEnabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.transformControlsEnabled, transformControlsEnabled)
    },
    {undoable: false},
  )
}

export function persistSelectionBoxEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  enabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.selectionBoxEnabled, enabled)
    },
    {undoable: false},
  )
}

export function persistLightHelpersEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  enabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.lightHelpersEnabled, enabled)
    },
    {undoable: false},
  )
}

export function persistFogEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  enabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.fogEnabled, enabled)
    },
    {undoable: false},
  )
}

export function persistSnapEnabled(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  enabled: boolean,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.snapEnabled, enabled)
    },
    {undoable: false},
  )
}

export function persistTransformMode(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  mode: TransformMode,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.transformMode, mode)
    },
    {undoable: false},
  )
}

export function persistTransformSpace(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  space: TransformSpace,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.transformSpace, space)
    },
    {undoable: false},
  )
}

export function persistViewMode(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  viewMode: ViewMode,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.viewMode, viewMode)
    },
    {undoable: false},
  )
}

export function persistIsolatedObject(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  path: string,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.isolatedObject, path)
    },
    {undoable: false},
  )
}

export function persistActiveCameraName(
  studio: StudioLike,
  stateObj: DevtoolsStateObject,
  cameraName: string,
): void {
  studio.transaction(
    ({set}) => {
      set(stateObj.props.activeCameraName, cameraName)
    },
    {undoable: false},
  )
}
