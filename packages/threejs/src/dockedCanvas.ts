import type {Camera} from 'three'
import type {ThreejsRenderer} from './types'

export type DockRect = {
  top: number
  left: number
  width: number
  height: number
}

export type DockedCanvasConfig = {
  studio: {
    ui: {
      /** Missing on older Studio versions; then nothing is fitted. */
      fitDockedCanvas?: (
        canvas: HTMLCanvasElement,
        options?: {
          overlay?: HTMLElement
          onResize?: (size: {width: number; height: number}) => void
        },
      ) => () => void
    }
  }
  renderer: ThreejsRenderer
  /** Cameras whose aspect is updated when the canvas size changes. */
  getCameras: () => Camera[]
  /** Element that sits over the canvas and receives events; fitted like the canvas. */
  controlsElement?: HTMLElement
  /** Called after we resize the renderer (e.g. to resize post-processing buffers). */
  onViewportResize?: (size: {width: number; height: number}) => void
}

type SizedRenderer = {
  getSize(target: {
    x: number
    y: number
    set(x: number, y: number): unknown
  }): unknown
  setSize(width: number, height: number, updateStyle?: boolean): void
}

type PerspectiveLike = Camera & {
  isPerspectiveCamera?: boolean
  aspect: number
  updateProjectionMatrix(): void
}

/**
 * Keeps the canvas matching the docked viewport for apps whose canvas is
 * `position: fixed`, sized with 100vw/100vh, or sized from `window.innerWidth`.
 * Studio does the fitting (`studio.ui.fitDockedCanvas`); this resizes the
 * renderer and cameras to the size it reports. Returns a disposer.
 */
export function setupDockedCanvas(config: DockedCanvasConfig): () => void {
  const {studio, renderer, getCameras, controlsElement, onViewportResize} =
    config
  if (typeof studio.ui.fitDockedCanvas !== 'function') return () => {}

  const onResize = ({width, height}: {width: number; height: number}) => {
    const sized = renderer as unknown as Partial<SizedRenderer>
    if (
      typeof sized.getSize !== 'function' ||
      typeof sized.setSize !== 'function'
    ) {
      return
    }
    const current = {
      x: 0,
      y: 0,
      set(x: number, y: number) {
        this.x = x
        this.y = y
      },
    }
    sized.getSize(current)
    if (Math.abs(current.x - width) <= 1 && Math.abs(current.y - height) <= 1) {
      return
    }

    sized.setSize(width, height, false)
    for (const camera of getCameras() as PerspectiveLike[]) {
      if (camera.isPerspectiveCamera) {
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
    }
    onViewportResize?.({width, height})
  }

  return studio.ui.fitDockedCanvas(renderer.domElement, {
    overlay: controlsElement,
    onResize,
  })
}
