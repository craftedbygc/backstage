import {Matrix4, Quaternion, Vector3} from 'three'
import type {Camera} from 'three'

/** The slice of Perspective/OrthographicCamera that gets swapped. */
type ProjectionFields = Camera & {
  isPerspectiveCamera?: boolean
  isOrthographicCamera?: boolean
  near?: number
  far?: number
  zoom?: number
  fov?: number
  aspect?: number
  view?: unknown
  left?: number
  right?: number
  top?: number
  bottom?: number
}

/** Euler and Quaternion keep their values in these fields; writing them skips the cross-update callbacks. */
type RotationFields = {_x: number; _y: number; _z: number}
type EulerFields = RotationFields & {_order: string}
type QuaternionFields = RotationFields & {_w: number}

type CameraSnapshot = {
  matrix: Matrix4
  matrixWorld: Matrix4
  matrixWorldInverse: Matrix4
  projectionMatrix: Matrix4
  projectionMatrixInverse: Matrix4
  position: Vector3
  quaternion: [number, number, number, number]
  euler: [number, number, number, string]
  scale: Vector3
  up: Vector3
  matrixAutoUpdate: boolean
  matrixWorldAutoUpdate: boolean
  matrixWorldNeedsUpdate: boolean
  layersMask: number
  near?: number
  far?: number
  zoom?: number
  fov?: number
  aspect?: number
  view?: unknown
  left?: number
  right?: number
  top?: number
  bottom?: number
}

function snapshot(camera: ProjectionFields): CameraSnapshot {
  const q = camera.quaternion as unknown as QuaternionFields
  const e = camera.rotation as unknown as EulerFields
  const perspective = camera.isPerspectiveCamera === true
  const orthographic = camera.isOrthographicCamera === true
  return {
    matrix: camera.matrix.clone(),
    matrixWorld: camera.matrixWorld.clone(),
    matrixWorldInverse: camera.matrixWorldInverse.clone(),
    projectionMatrix: camera.projectionMatrix.clone(),
    projectionMatrixInverse: camera.projectionMatrixInverse.clone(),
    position: camera.position.clone(),
    quaternion: [q._x, q._y, q._z, q._w],
    euler: [e._x, e._y, e._z, e._order],
    scale: camera.scale.clone(),
    up: camera.up.clone(),
    matrixAutoUpdate: camera.matrixAutoUpdate,
    matrixWorldAutoUpdate: camera.matrixWorldAutoUpdate,
    matrixWorldNeedsUpdate: camera.matrixWorldNeedsUpdate,
    layersMask: camera.layers.mask,
    near: camera.near,
    far: camera.far,
    zoom: camera.zoom,
    ...(perspective
      ? {fov: camera.fov, aspect: camera.aspect, view: camera.view}
      : {}),
    ...(orthographic
      ? {
          left: camera.left,
          right: camera.right,
          top: camera.top,
          bottom: camera.bottom,
          view: camera.view,
        }
      : {}),
  }
}

function restore(camera: ProjectionFields, saved: CameraSnapshot): void {
  camera.matrix.copy(saved.matrix)
  camera.matrixWorld.copy(saved.matrixWorld)
  camera.matrixWorldInverse.copy(saved.matrixWorldInverse)
  camera.projectionMatrix.copy(saved.projectionMatrix)
  camera.projectionMatrixInverse.copy(saved.projectionMatrixInverse)
  camera.position.copy(saved.position)
  camera.scale.copy(saved.scale)
  camera.up.copy(saved.up)

  // Setting either of quaternion/rotation rewrites the other (an euler past
  // PI would come back as its equivalent), so put both back verbatim.
  const q = camera.quaternion as unknown as QuaternionFields
  ;[q._x, q._y, q._z, q._w] = saved.quaternion
  const e = camera.rotation as unknown as EulerFields
  ;[e._x, e._y, e._z, e._order] = saved.euler

  camera.matrixAutoUpdate = saved.matrixAutoUpdate
  camera.matrixWorldAutoUpdate = saved.matrixWorldAutoUpdate
  camera.matrixWorldNeedsUpdate = saved.matrixWorldNeedsUpdate
  camera.layers.mask = saved.layersMask

  if (saved.near !== undefined) camera.near = saved.near
  if (saved.far !== undefined) camera.far = saved.far
  if (saved.zoom !== undefined) camera.zoom = saved.zoom
  if (camera.isPerspectiveCamera) {
    camera.fov = saved.fov
    camera.aspect = saved.aspect
    camera.view = saved.view
  }
  if (camera.isOrthographicCamera) {
    camera.left = saved.left
    camera.right = saved.right
    camera.top = saved.top
    camera.bottom = saved.bottom
    camera.view = saved.view
  }
}

const _local = new Matrix4()
const _position = new Vector3()
const _quaternion = new Quaternion()
const _scale = new Vector3()
const _parentInverse = new Matrix4()

/** Make `target` look exactly like `source` (a camera with no parent) to the renderer. */
function applyPose(target: ProjectionFields, source: ProjectionFields): void {
  source.updateMatrixWorld(true)

  // parent * local = the orbit camera's world pose
  _local.copy(source.matrixWorld)
  if (target.parent) {
    target.parent.updateWorldMatrix(true, false)
    _local.premultiply(_parentInverse.copy(target.parent.matrixWorld).invert())
  }
  _local.decompose(_position, _quaternion, _scale)
  target.position.copy(_position)
  target.quaternion.copy(_quaternion)
  target.scale.copy(_scale)
  target.up.copy(source.up)
  target.matrix.copy(_local)

  target.matrixAutoUpdate = false
  target.matrixWorldAutoUpdate = false
  target.matrixWorldNeedsUpdate = false
  target.matrixWorld.copy(source.matrixWorld)
  target.matrixWorldInverse.copy(source.matrixWorldInverse)
  target.projectionMatrix.copy(source.projectionMatrix)
  target.projectionMatrixInverse.copy(source.projectionMatrixInverse)

  target.layers.mask = source.layers.mask
  if (source.near !== undefined && target.near !== undefined) {
    target.near = source.near
  }
  if (source.far !== undefined && target.far !== undefined) {
    target.far = source.far
  }
  if (target.isPerspectiveCamera && source.isPerspectiveCamera) {
    target.fov = source.fov
    target.aspect = source.aspect
    target.zoom = source.zoom
    target.view = source.view ? {...(source.view as object)} : null
  }
}

let swapping = false

/**
 * Calls `callback` with `sceneCamera`. When `orbitCamera` is given, the scene
 * camera is made to look exactly like it for the duration of the call (pose,
 * projection, clipping, layers) and restored afterwards, even when `callback`
 * throws. Nested calls just run.
 *
 * The swap ends as soon as `callback` returns, so it must render
 * synchronously: a returned promise is not awaited.
 */
export function renderWithCamera<T>(
  sceneCamera: Camera,
  orbitCamera: Camera | null,
  callback: (camera: Camera) => T,
): T {
  if (!orbitCamera || swapping) return callback(sceneCamera)

  const camera = sceneCamera as ProjectionFields
  const saved = snapshot(camera)
  swapping = true
  try {
    applyPose(camera, orbitCamera as ProjectionFields)
    const result = callback(sceneCamera)
    if (typeof (result as {then?: unknown} | undefined)?.then === 'function') {
      console.warn(
        '[backstage-threejs] devtools.render() restores the camera as soon as the callback returns. Render synchronously; an async callback renders with the scene camera.',
      )
    }
    return result
  } finally {
    swapping = false
    restore(camera, saved)
  }
}
