import {Euler, MathUtils, Quaternion, Vector3} from 'three'
import type {Camera} from 'three'
import {pathTools} from '@unseenco/backstage/studio'
import type {
  PathEdit,
  PathInView,
  PathUnderObject,
} from '@unseenco/backstage/studio'
import {
  getObject3DForSheetObject,
  getSheetObjectForObject3D,
} from './objectRegistry'
import {pathToWorld} from './pathOverlay'
import {createObjectTransformScrub} from './persistObjectTransform'
import type {StudioLike} from './persistence'

type Vec3 = [number, number, number]

/** Changing where a camera is, or looks. All amounts are from where it started. */
export type CameraEdit = {
  /** How far away things are, where there is nothing to measure it by. */
  usualDepth: number
  /** By an amount to the camera's right, up and back, in the world. */
  moveBy(x: number, y: number, z: number): void
  /** By angles to its right and up. */
  aimBy(right: number, up: number): void
  end(commit: boolean): void
}

/** The parts of a camera that Backstage has, and so can change. */
export type EditableParts = {move: boolean; aim: boolean}

export function editablePartsOf(camera: Camera): EditableParts {
  const value = getSheetObjectForObject3D(camera)?.value as
    {transform?: {position?: unknown; rotation?: unknown}} | undefined
  return {
    move: !!value?.transform?.position,
    aim: !!value?.transform?.rotation,
  }
}

/**
 * Starts changing a camera. One that is on a path now changes the path, since
 * that is where its place comes from. Any other changes its own values.
 */
export function startCameraEdit(
  camera: Camera,
  studio: StudioLike,
): CameraEdit | undefined {
  const sheetObject = getSheetObjectForObject3D(camera)
  if (!sheetObject) return undefined
  const path = pathTools?.pathUnder(sheetObject)
  return path ? startPathEdit(path, camera) : startOwnEdit(camera, studio)
}

const poseOf = (camera: Camera) => ({
  position: camera.getWorldPosition(new Vector3()),
  quaternion: camera.getWorldQuaternion(new Quaternion()),
})

/** The camera would leave what is being changed. */
const pausePlayback = (camera: Camera) => {
  // Lite has no sequences
  if (pathTools) getSheetObjectForObject3D(camera)?.sheet.sequence.pause()
}

/** Bends the path to go where the camera is, and sets a look key to aim it. */
function startPathEdit(view: PathUnderObject, camera: Camera): CameraEdit {
  const tools = pathTools!
  const {maths} = tools
  const {path, time} = view
  const toPath = pathToWorld(view).invert()
  const {position, quaternion} = poseOf(camera)
  let edit: PathEdit | undefined
  const set = (next: PathInView['path']) => {
    if (!edit) pausePlayback(camera)
    edit ??= tools.edit(view)
    edit.set(next)
  }
  return {
    usualDepth: maths.getPathSampler(path).curve.length * 0.2,
    moveBy(x, y, z) {
      const to = new Vector3(x, y, z)
        .applyQuaternion(quaternion)
        .add(position)
        .applyMatrix4(toPath)
      set(maths.movePathAt(path, time, to.toArray() as Vec3))
    },
    aimBy(right, up) {
      const aim = new Vector3(Math.tan(right), Math.tan(up), -1)
        .applyQuaternion(quaternion)
        .transformDirection(toPath)
      const direction = maths.directionOf(aim.toArray() as Vec3)
      if (!direction) return
      const aimed = maths.aimPathAt(path, time, direction, (key) =>
        tools.positionOf(view, key),
      )
      set(aimed.path)
    },
    end: (commit) => edit?.end(commit),
  }
}

/** Just short of straight up or down, where left and right would swap. */
const MAX_PITCH = MathUtils.degToRad(89.9)

/** Changes the position and rotation props, with keyframes if they have them. */
function startOwnEdit(camera: Camera, studio: StudioLike): CameraEdit {
  const sheetObject = getSheetObjectForObject3D(camera)!
  const {position, quaternion} = poseOf(camera)
  const {parent} = camera
  const toParent = parent?.getWorldQuaternion(new Quaternion()).invert()
  const rotation = camera.rotation.clone()
  const forward = new Vector3(0, 0, -1).applyQuaternion(quaternion)
  const pitch = Math.asin(MathUtils.clamp(forward.y, -1, 1))
  const scrub = createObjectTransformScrub(studio)
  let hasChanged = false

  const change = (apply: () => void) => {
    if (!hasChanged) {
      pausePlayback(camera)
      scrub.begin(camera)
      hasChanged = true
    }
    apply()
    scrub.capture(sheetObject, camera)
  }
  return {
    usualDepth: position.length() || 1,
    moveBy(x, y, z) {
      const to = new Vector3(x, y, z).applyQuaternion(quaternion).add(position)
      change(() => camera.position.copy(parent ? parent.worldToLocal(to) : to))
    },
    aimBy(right, up) {
      const tilt = MathUtils.clamp(
        up,
        Math.min(0, -MAX_PITCH - pitch),
        Math.max(0, MAX_PITCH - pitch),
      )
      // Turning is around the world's up, so that the horizon stays level.
      // Things move less across the view the more it looks up or down.
      const turn = -right / Math.max(Math.cos(pitch), 0.3)
      const to = quaternion
        .clone()
        .premultiply(yaw(turn))
        .multiply(new Quaternion().setFromAxisAngle(RIGHT, tilt))
      if (toParent) to.premultiply(toParent)
      change(() => {
        camera.rotation.copy(
          nearestEuler(
            new Euler().setFromQuaternion(to, rotation.order),
            rotation,
          ),
        )
      })
    },
    end: (commit) => scrub.end(commit),
  }
}

const RIGHT = new Vector3(1, 0, 0)
const yaw = (angle: number) =>
  new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle)

/**
 * The same rotation, in the angles that are closest to `to`. Any rotation can be
 * written in several ways, and between keyframes a jump from one to another
 * would spin the camera around.
 */
export function nearestEuler(euler: Euler, to: Euler): Euler {
  const {x, y, z, order} = euler
  const near = (angle: number, target: number) =>
    angle - Math.round((angle - target) / (2 * Math.PI)) * 2 * Math.PI
  // The other way flips the outer two and mirrors the middle one
  const middle = order[1]
  const flip = (axis: string, angle: number) =>
    axis === middle ? Math.PI - angle : angle + Math.PI
  const [best] = [
    [x, y, z],
    [flip('X', x), flip('Y', y), flip('Z', z)],
  ]
    .map(([a, b, c]) => {
      const angles = [near(a, to.x), near(b, to.y), near(c, to.z)] as const
      const off =
        Math.abs(angles[0] - to.x) +
        Math.abs(angles[1] - to.y) +
        Math.abs(angles[2] - to.z)
      return {angles, off}
    })
    .sort((a, b) => a.off - b.off)
  return new Euler(...best.angles, order)
}

/** The path of `views` that has the camera on it now. */
export const findPathOfCamera = (
  views: readonly PathInView[],
  camera: Camera,
): PathUnderObject | undefined =>
  views.find(
    (view): view is PathUnderObject =>
      view.time !== undefined &&
      !!view.host &&
      getObject3DForSheetObject(view.host) === camera,
  )
