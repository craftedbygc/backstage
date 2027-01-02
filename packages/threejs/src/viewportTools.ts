import {
  Box3,
  MeshBasicMaterial,
  MeshNormalMaterial,
  MeshStandardMaterial,
  Sphere,
  Vector3,
} from 'three'
import type {Camera, Material, Object3D, PerspectiveCamera, Scene} from 'three'
import {isHelperObject} from './debugObjects'

/** Camera layer used to show only the isolated object. */
export const ISOLATE_LAYER = 31
const FRAME_MARGIN = 1.2

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------

type GeometryLike = {
  boundingBox: Box3 | null
  computeBoundingBox(): void
}

const _childBox = new Box3()

/** World bounds of an object's subtree, ignoring devtools helpers. */
export function getWorldBounds(object: Object3D, target = new Box3()): Box3 {
  target.makeEmpty()
  object.updateWorldMatrix(true, true)

  const visit = (current: Object3D) => {
    if (current !== object && isHelperObject(current)) return
    const o = current as Object3D & {
      geometry?: GeometryLike
      isInstancedMesh?: boolean
      boundingBox?: Box3 | null
      computeBoundingBox?: () => void
    }
    if (o.geometry) {
      let local: Box3 | null = null
      if (o.isInstancedMesh && o.computeBoundingBox) {
        if (!o.boundingBox) o.computeBoundingBox()
        local = o.boundingBox ?? null
      } else {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        local = o.geometry.boundingBox
      }
      if (local && !local.isEmpty()) {
        target.union(_childBox.copy(local).applyMatrix4(current.matrixWorld))
      }
    }
    for (const child of current.children) visit(child)
  }
  visit(object)
  return target
}

export type FramePose = {
  position: Vector3
  target: Vector3
  near: number
  far: number
}

/**
 * Where to put a perspective camera so a sphere fits the smaller of its two
 * fovs with a margin, keeping its current view direction. Near shrinks and
 * far grows only when needed.
 */
export function computeFramePose(options: {
  center: Vector3
  /** Sphere radius, or 0 for objects without bounds. */
  radius: number
  position: Vector3
  target: Vector3
  fov: number
  aspect: number
  near: number
  far: number
}): FramePose {
  const {center, radius, fov, aspect} = options
  const direction = options.target.clone().sub(options.position)
  const currentDistance = direction.length()
  if (currentDistance < 1e-9) direction.set(0, 0, -1)
  else direction.divideScalar(currentDistance)

  const vFov = (fov * Math.PI) / 180
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(aspect, 1e-6))
  const minFov = Math.min(vFov, hFov)

  const distance =
    radius > 0
      ? (radius / Math.sin(minFov / 2)) * FRAME_MARGIN
      : Math.max(currentDistance * 0.1, 1)

  const nearestPoint = Math.max(distance - radius, distance * 0.01)
  const farthestPoint = distance + radius
  return {
    position: center.clone().addScaledVector(direction, -distance),
    target: center.clone(),
    near: Math.min(options.near, nearestPoint * 0.5),
    far: Math.max(options.far, farthestPoint * 2),
  }
}

const _box = new Box3()
const _sphere = new Sphere()
const _worldPosition = new Vector3()

export function frameObject(
  orbitCamera: PerspectiveCamera,
  controls: {target: Vector3; update(): unknown},
  object: Object3D,
): void {
  getWorldBounds(object, _box)
  let radius = 0
  if (_box.isEmpty()) {
    object.getWorldPosition(_worldPosition)
  } else {
    _box.getBoundingSphere(_sphere)
    _worldPosition.copy(_sphere.center)
    radius = _sphere.radius
  }

  const pose = computeFramePose({
    center: _worldPosition,
    radius,
    position: orbitCamera.position,
    target: controls.target,
    fov: orbitCamera.fov,
    aspect: orbitCamera.aspect,
    near: orbitCamera.near,
    far: orbitCamera.far,
  })
  orbitCamera.position.copy(pose.position)
  controls.target.copy(pose.target)
  orbitCamera.near = pose.near
  orbitCamera.far = pose.far
  orbitCamera.updateProjectionMatrix()
  controls.update()
}

// ---------------------------------------------------------------------------
// Isolate (camera layer, never `visible`)
// ---------------------------------------------------------------------------

export type Isolation = {
  isActive(): boolean
  getRoot(): Object3D | null
  isolate(root: Object3D, scene: Object3D): void
  /** Enable the layer on extras (helpers, gizmo, box) that appeared since. */
  refresh(): void
  clear(): void
}

export function createIsolation(options: {
  getOrbitCamera: () => Camera
  /** The scene camera whose layer mask the orbit camera mirrors again on exit. */
  getSceneCamera: () => Camera
  /** The extension's own objects that must stay visible while isolated. */
  getExtras: () => Object3D[]
}): Isolation {
  let root: Object3D | null = null
  let scene: Object3D | null = null
  // Only objects we switched the layer on for, so exit restores nothing else.
  const enabled = new Set<Object3D>()

  const enable = (object: Object3D) => {
    if (object.layers.isEnabled(ISOLATE_LAYER)) return
    object.layers.enable(ISOLATE_LAYER)
    enabled.add(object)
  }
  const enableSubtree = (object: Object3D) => object.traverse(enable)

  const release = () => {
    for (const object of enabled) object.layers.disable(ISOLATE_LAYER)
    enabled.clear()
  }

  const refresh = () => {
    if (!root || !scene) return
    for (const extra of options.getExtras()) enableSubtree(extra)
  }

  return {
    isActive: () => root !== null,
    getRoot: () => root,
    isolate(nextRoot, nextScene) {
      release()
      root = nextRoot
      scene = nextScene
      enableSubtree(nextRoot)
      scene.traverse((object) => {
        if ((object as Object3D & {isLight?: boolean}).isLight) enable(object)
      })
      refresh()
      options.getOrbitCamera().layers.set(ISOLATE_LAYER)
    },
    refresh,
    clear() {
      if (!root) return
      release()
      root = null
      scene = null
      options.getOrbitCamera().layers.mask =
        options.getSceneCamera().layers.mask
    },
  }
}

// ---------------------------------------------------------------------------
// View modes (scene.overrideMaterial, orbit mode only)
// ---------------------------------------------------------------------------

export type ViewMode = 'shaded' | 'wireframe' | 'normals' | 'clay'

export const VIEW_MODE_LABELS: Record<ViewMode, string> = {
  shaded: 'Shaded',
  wireframe: 'Wireframe',
  normals: 'Normals',
  clay: 'Clay',
}

export type ViewModeManager = {
  getMode(): ViewMode
  setMode(mode: ViewMode): void
  /** Apply the mode to `scene`, or restore the app's own material when null. */
  sync(scene: Scene | null): void
  /** Shows the app's own materials until the returned function is called. */
  suspend(): () => void
  dispose(): void
}

/** `allowOverride` is missing from older three versions and typings. */
type OverridableMaterial = Material & {allowOverride?: boolean}

type PositionNodeMaterial = Material & {
  positionNode?: {isNode?: boolean; getCacheKey(): number | string} | null
}

/**
 * `WebGPURenderer` lends each object's `positionNode` to the override material,
 * but doesn't look at it when it picks a compiled shader. Without this, objects
 * with different nodes share one shader, and some are drawn in the wrong shape.
 */
function keepPositionNodesApart<T extends Material>(material: T): T {
  material.customProgramCacheKey = function (this: PositionNodeMaterial) {
    const node = this.positionNode
    return node?.isNode ? `${this.type}:${node.getCacheKey()}` : this.type
  }
  return material
}

export function createViewModeManager(): ViewModeManager {
  let mode: ViewMode = 'shaded'
  const materials: Partial<Record<ViewMode, Material>> = {}
  let appliedScene: Scene | null = null
  let savedOverride: Material | null = null
  /** Line, point and sprite materials: mesh materials draw them as garbage. */
  const excluded = new Set<OverridableMaterial>()

  const excludeNonMeshes = (scene: Scene) => {
    scene.traverse((object) => {
      const o = object as Object3D & {
        isLine?: boolean
        isPoints?: boolean
        isSprite?: boolean
        material?: OverridableMaterial | OverridableMaterial[]
      }
      if (!o.material || !(o.isLine || o.isPoints || o.isSprite)) return
      for (const material of [o.material].flat()) {
        if (material.allowOverride !== true) continue
        material.allowOverride = false
        excluded.add(material)
      }
    })
  }

  const getMaterial = (viewMode: ViewMode): Material | null => {
    if (viewMode === 'shaded') return null
    return (materials[viewMode] ??= keepPositionNodesApart(
      viewMode === 'wireframe'
        ? new MeshBasicMaterial({wireframe: true})
        : viewMode === 'normals'
          ? new MeshNormalMaterial()
          : new MeshStandardMaterial({
              color: 0xb8b8b8,
              roughness: 0.9,
              metalness: 0,
            }),
    ))
  }

  const restore = () => {
    if (!appliedScene) return
    appliedScene.overrideMaterial = savedOverride
    appliedScene = null
    savedOverride = null
    for (const material of excluded) material.allowOverride = true
    excluded.clear()
  }

  const sync = (scene: Scene | null) => {
    const material = scene ? getMaterial(mode) : null
    if (!scene || !material) {
      restore()
      return
    }
    if (appliedScene !== scene) {
      restore()
      appliedScene = scene
      savedOverride = scene.overrideMaterial
      excludeNonMeshes(scene)
    }
    scene.overrideMaterial = material
  }

  return {
    getMode: () => mode,
    setMode(next) {
      mode = next
    },
    sync,
    suspend() {
      const scene = appliedScene
      if (!scene) return () => {}
      const override = scene.overrideMaterial
      scene.overrideMaterial = savedOverride
      return () => {
        scene.overrideMaterial = override
      }
    },
    dispose() {
      restore()
      for (const material of Object.values(materials)) material?.dispose()
    },
  }
}

// ---------------------------------------------------------------------------
// Gizmo snapping
// ---------------------------------------------------------------------------

/** Gizmo snap steps: world units, degrees, scale units. */
export type SnapSteps = {translate: number; rotate: number; scale: number}

export const DEFAULT_SNAP_STEPS: SnapSteps = {
  translate: 0.5,
  rotate: 15,
  scale: 0.1,
}

/** Fill in defaults; anything that isn't a positive number falls back to the default. */
export function resolveSnapSteps(steps?: Partial<SnapSteps>): SnapSteps {
  const pick = (value: number | undefined, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : fallback
  return {
    translate: pick(steps?.translate, DEFAULT_SNAP_STEPS.translate),
    rotate: pick(steps?.rotate, DEFAULT_SNAP_STEPS.rotate),
    scale: pick(steps?.scale, DEFAULT_SNAP_STEPS.scale),
  }
}

/**
 * Values for TransformControls' `setTranslationSnap` / `setRotationSnap`
 * (radians) / `setScaleSnap`. Holding Shift inverts the toggle.
 */
export function computeSnap(
  steps: SnapSteps,
  enabled: boolean,
  shiftHeld: boolean,
): {translation: number | null; rotation: number | null; scale: number | null} {
  if (enabled === shiftHeld) {
    return {translation: null, rotation: null, scale: null}
  }
  return {
    translation: steps.translate,
    rotation: (steps.rotate * Math.PI) / 180,
    scale: steps.scale,
  }
}
