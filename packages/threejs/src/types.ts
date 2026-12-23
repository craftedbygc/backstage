import type {WebGLRenderer} from 'three'

/**
 * Minimal types compatible with `@unseenco/backstage/studio`'s `IExtension`.
 * Defined locally so this package can compile without depending on studio source.
 */

/**
 * Structural stand-in for three.js `WebGPURenderer` (not in all `@types/three` versions).
 * Both WebGL and WebGPU renderers expose `domElement` for controls and raycasting.
 */
export type WebGPURendererLike = {
  readonly domElement: HTMLCanvasElement
  getSize?(target: {
    x: number
    y: number
    set(x: number, y: number): unknown
  }): unknown
  setSize?(width: number, height: number, updateStyle?: boolean): void
  getPixelRatio?(): number
}

/** Renderer accepted by `buildExtension()` and related devtools setup. */
export type ThreejsRenderer = WebGLRenderer | WebGPURendererLike
export type ToolConfigIcon = {
  type: 'Icon'
  svgSource: string
  title: string
  onClick: () => void
  selected?: boolean
}

export type ToolConfigOption = {
  value: string
  label: string
  svgSource: string
}

export type ToolConfigSwitch = {
  type: 'Switch'
  value: string
  onChange: (value: string) => void
  options: ToolConfigOption[]
}

export type ToolconfigFlyoutMenuItem = {
  label: string
  onClick?: () => void
  showUnsavedIndicator?: boolean
  checked?: boolean
  separatorBefore?: boolean
}

export type ToolConfigFlyoutMenu = {
  type: 'Flyout'
  label: string
  items: ToolconfigFlyoutMenuItem[]
  showUnsavedIndicator?: boolean
}

export type ToolConfig =
  ToolConfigIcon | ToolConfigSwitch | ToolConfigFlyoutMenu

export type ToolsetConfig = Array<ToolConfig>

/** A pane type the extension adds (matches Studio's `PaneClassDefinition`). */
export type ExtensionPaneDefinition = {
  class: string
  defaultSize?: {width: number; height: number}
  mount: (opts: {paneId: string; node: HTMLElement}) => () => void
}

export interface BackstageExtension {
  id: string
  panes?: Array<ExtensionPaneDefinition>
  toolbars?: {
    [key in 'global' | string]: (
      set: (config: ToolsetConfig) => void,
      studio: unknown,
    ) => () => void
  }
}
