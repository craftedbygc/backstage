import type {WebGLRenderer} from 'three'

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
