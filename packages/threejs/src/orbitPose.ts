import {Quaternion, Vector3} from 'three'
import type {Object3D} from 'three'

export type OrbitPose = {
  position: Vector3
  quaternion: Quaternion
  target: Vector3
}

const _scale = new Vector3()

/**
 * World pose of a scene camera plus an orbit target straight ahead of it, so
 * the first switch into orbit mode doesn't turn the view. The target sits at
 * the origin's depth when that is in front of the camera, else 10% of the
 * origin's distance (or 1) away.
 */
export function computeOrbitStartPose(camera: Object3D): OrbitPose {
  camera.updateWorldMatrix(true, false)
  const position = new Vector3()
  const quaternion = new Quaternion()
  camera.matrixWorld.decompose(position, quaternion, _scale)

  const forward = new Vector3(0, 0, -1).applyQuaternion(quaternion)
  const toOrigin = -position.dot(forward)
  const distance = toOrigin > 0 ? toOrigin : position.length() * 0.1 || 1
  const target = position.clone().addScaledVector(forward, distance)

  return {position, quaternion, target}
}
