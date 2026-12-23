import type {ToolConfig} from '@unseenco/backstage/studio'
import {
  frameIcon,
  isolateIcon,
  localSpaceIcon,
  rotateIcon,
  scaleIcon,
  snapIcon,
  translateIcon,
  worldSpaceIcon,
} from './icons'
import type {TransformMode, TransformSpace} from './transformControlsSetup'
import {VIEW_MODE_LABELS} from './viewportTools'
import type {ViewMode} from './viewportTools'

const VIEW_MODES: ViewMode[] = ['shaded', 'wireframe', 'normals', 'clay']

export type CameraFlyoutState = {
  cameras: Array<{name: string}>
  activeIndex: number
  onSelect: (index: number) => void
}

/** `Camera: <name>` flyout; only when the active scene has several cameras. */
export function buildCameraFlyout(
  state: CameraFlyoutState,
): ToolConfig | undefined {
  if (state.cameras.length < 2) return undefined
  return {
    type: 'Flyout',
    label: `Camera: ${state.cameras[state.activeIndex]?.name ?? ''}`,
    items: state.cameras.map((camera, index) => ({
      label: camera.name,
      checked: index === state.activeIndex,
      onClick: () => state.onSelect(index),
    })),
  }
}

/** Appends the key to a tooltip when the shortcuts are on. */
const withKey = (label: string, key: string, shortcuts: boolean) =>
  shortcuts ? `${label} (${key})` : label

export type GizmoToolsState = {
  mode: TransformMode
  space: TransformSpace
  snapEnabled: boolean
  shortcuts: boolean
  onMode: (mode: TransformMode) => void
  onSpace: (space: TransformSpace) => void
  onToggleSnap: () => void
}

/** Gizmo mode and space switches plus the snap toggle. */
export function buildGizmoTools(state: GizmoToolsState): ToolConfig[] {
  const {shortcuts} = state
  return [
    {
      type: 'Switch',
      value: state.mode,
      onChange: (value) => state.onMode(value as TransformMode),
      options: [
        {
          value: 'translate',
          label: withKey('Translate', 'W', shortcuts),
          svgSource: translateIcon,
        },
        {
          value: 'rotate',
          label: withKey('Rotate', 'E', shortcuts),
          svgSource: rotateIcon,
        },
        {
          value: 'scale',
          label: withKey('Scale', 'R', shortcuts),
          svgSource: scaleIcon,
        },
      ],
    },
    {
      type: 'Switch',
      value: state.space,
      onChange: (value) => state.onSpace(value as TransformSpace),
      options: [
        {value: 'world', label: 'World space', svgSource: worldSpaceIcon},
        {value: 'local', label: 'Local space', svgSource: localSpaceIcon},
      ],
    },
    {
      type: 'Icon',
      svgSource: snapIcon,
      title: state.snapEnabled
        ? 'Snapping on (hold Shift to turn off while dragging)'
        : 'Snapping off (hold Shift to snap while dragging)',
      selected: state.snapEnabled,
      onClick: state.onToggleSnap,
    },
  ]
}

export type ViewToolsState = {
  shortcuts: boolean
  hasInspectedObject: boolean
  isolated: boolean
  viewMode: ViewMode
  selectionBoxEnabled: boolean
  lightHelpersEnabled: boolean
  fogEnabled: boolean
  onFrame: () => void
  onToggleIsolate: () => void
  onViewMode: (mode: ViewMode) => void
  onToggleSelectionBox: () => void
  onToggleLightHelpers: () => void
  onToggleFog: () => void
}

/** Orbit-mode tools: frame, isolate and the View menu. */
export function buildViewTools(state: ViewToolsState): ToolConfig[] {
  const tools: ToolConfig[] = []

  if (state.hasInspectedObject || state.isolated) {
    tools.push({
      type: 'Icon',
      svgSource: frameIcon,
      title: withKey('Frame selection', 'F', state.shortcuts),
      onClick: state.onFrame,
    })
    tools.push({
      type: 'Icon',
      svgSource: isolateIcon,
      title: state.isolated ? 'Show everything' : 'Isolate selected',
      selected: state.isolated,
      onClick: state.onToggleIsolate,
    })
  }

  tools.push({
    type: 'Flyout',
    label:
      state.viewMode === 'shaded'
        ? 'View'
        : `View: ${VIEW_MODE_LABELS[state.viewMode]}`,
    items: [
      ...VIEW_MODES.map((mode) => ({
        label: VIEW_MODE_LABELS[mode],
        checked: state.viewMode === mode,
        onClick: () => state.onViewMode(mode),
      })),
      {
        label: 'Selection box',
        checked: state.selectionBoxEnabled,
        separatorBefore: true,
        onClick: state.onToggleSelectionBox,
      },
      {
        label: 'Light helpers',
        checked: state.lightHelpersEnabled,
        onClick: state.onToggleLightHelpers,
      },
      {
        label: 'Fog',
        checked: state.fogEnabled,
        onClick: state.onToggleFog,
      },
    ],
  })

  return tools
}
