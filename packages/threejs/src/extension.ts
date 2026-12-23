/**
 * @packageDocumentation
 *
 * Studio extension entry for `@unseenco/backstage/threejs`.
 * Depends on `@unseenco/backstage/studio`. Runtime helpers (`autoAddObject`, etc.)
 * live on the package root and do not pull in Studio.
 */

export {buildExtension} from './buildExtension'
export {EXTENSION_ID} from './constants'

export type {
  CameraSwitchCallback,
  OrbitModeSwitchCallback,
  SceneConfig,
  SceneSwitchCallback,
  ThreejsDevtools,
  ThreejsDevtoolsConfig,
} from './buildExtension'

export type {DevtoolsState, StudioLike} from './persistence'
export type {ThreejsRenderer, WebGPURendererLike} from './types'
export type {
  CameraSwitcherLike,
  NamedCamera,
  SceneCameraEntry,
} from './sceneCameras'
export type {SnapSteps, ViewMode} from './viewportTools'
export type {DockRect} from './dockedCanvas'

export type {
  BackstageExtension,
  ToolConfig,
  ToolConfigSwitch,
  ToolconfigFlyoutMenuItem,
  ToolsetConfig,
} from './types'
