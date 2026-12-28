import type {PathInput} from '@unseenco/backstage'
import {
  AnimationMixer,
  Euler,
  LoopOnce,
  Matrix4,
  PropertyBinding,
  Vector3,
} from 'three'
import type {AnimationClip, Object3D} from 'three'
import {fitPath} from '@unseenco/backstage-shared/paths/fitPath'
import {distanceBetween, lengthOf} from '@unseenco/backstage-shared/paths/vec3'

type Vec3 = [number, number, number]

/** What `GLTFLoader` gives, or anything else with a scene and its animations. */
export type GLTFLike = {scene: Object3D; animations?: AnimationClip[]}

/** Options for {@link pathFromGLB}: where in the file the path is. */
export type PathFromGLBOptions =
  | {
      /** The name of an animated camera. */
      camera: string
    }
  | {
      /** The name of anything else that is animated, or whose parent is. */
      object: string
    }
  | {
      /**
       * The name of a curve. Needs the
       * {@link https://backstage.unseen.co/docs/guide/manual/camera-paths#from-blender | Blender add-on},
       * since a GLB has no curves.
       */
      curve: string
    }

/** Written by the Blender add-on (`docs/public/backstage_paths.py`). */
const CURVE_PROPERTY = 'backstage_path'

type SavedCurve = {
  closed?: boolean
  /** `[position]` or `[position, handle before, handle after]`. */
  points: Vec3[][]
}

/** How often a move is read, in frames per second, and at most. */
const FRAME_RATE = 60
const MAX_FRAMES = 900

/**
 * Makes the value of a `types.path()` prop from a GLB, such as one that Blender
 * exported.
 *
 * With `camera` or `object`, it follows how that moves in the file's animations:
 * its position, its timing and where it looks, with as few points as that takes.
 * With `curve` it has the points and handles of a Blender curve.
 *
 * @param gltf - What `GLTFLoader` loaded
 * @param options - What to make it from
 * @returns A default for `types.path()`
 *
 * @example
 * ```ts
 * const gltf = await new GLTFLoader().loadAsync('/scene.glb')
 * const fly = sheet.object('Fly through', {
 *   path: types.path(pathFromGLB(gltf, {camera: 'Camera'})),
 * })
 * ```
 */
export function pathFromGLB(
  gltf: GLTFLike,
  options: PathFromGLBOptions,
): PathInput {
  if ('curve' in options) return pathFromCurve(gltf, options.curve)
  return 'camera' in options
    ? pathFromMove(gltf, options.camera, true)
    : pathFromMove(gltf, options.object, false)
}

function find(gltf: GLTFLike, name: string): Object3D {
  // GLTFLoader leaves out spaces and dots, and keeps the name as it was here
  const loaded = PropertyBinding.sanitizeNodeName(name)
  let found: Object3D | undefined
  gltf.scene.traverse((object) => {
    if (object.userData.name === name || object.name === name) found = object
    else if (object.name === loaded) found ??= object
  })
  if (!found) {
    const names: string[] = []
    gltf.scene.traverse((o) => {
      if (o.name && names.length < 20) names.push(`"${o.name}"`)
    })
    throw new Error(
      `pathFromGLB(): there is no "${name}" in the file. It has ${names.join(', ')}.`,
    )
  }
  return found
}

/** Its matrix in the space of the file's scene, wherever that is on the page. */
function matrixInScene(object: Object3D, scene: Object3D): Matrix4 {
  const matrix = new Matrix4()
  let current: Object3D | null = object
  while (current && current !== scene) {
    if (current.matrixAutoUpdate) current.updateMatrix()
    matrix.premultiply(current.matrix)
    current = current.parent
  }
  return matrix
}

function pathFromMove(
  gltf: GLTFLike,
  name: string,
  isCamera: boolean,
): PathInput {
  const object = find(gltf, name)
  const nodes = new Set<string>()
  let current: Object3D | null = object
  while (current && current !== gltf.scene) {
    nodes.add(current.uuid).add(current.name)
    current = current.parent
  }
  const isAbout = (trackName: string) => {
    try {
      const {nodeName} = PropertyBinding.parseTrackName(trackName)
      return !!nodeName && nodes.has(nodeName)
    } catch {
      return false
    }
  }
  const clips = (gltf.animations ?? []).filter((clip) =>
    clip.tracks.some((track) => isAbout(track.name)),
  )
  const keyTimes = clips.flatMap((clip) =>
    clip.tracks
      .filter((track) => isAbout(track.name))
      .flatMap(({times}) => [times[0], times[times.length - 1]]),
  )
  const start = Math.min(...keyTimes)
  const end = Math.max(...keyTimes)
  if (!(end > start)) {
    throw new Error(
      `pathFromGLB(): "${name}" doesn't move in the file's animations. Export it with its animation, or give a "curve".`,
    )
  }

  const frames = Math.min(
    Math.max(Math.round((end - start) * FRAME_RATE), 60),
    MAX_FRAMES,
  )
  const times: number[] = []
  const positions: Vec3[] = []
  const directions: Vec3[] = []
  const rolls: number[] = []
  const front = new Vector3(0, 0, isCamera ? -1 : 1)

  const mixer = new AnimationMixer(gltf.scene)
  for (const clip of clips) {
    const action = mixer.clipAction(clip)
    action.clampWhenFinished = true
    // Once: at its end a repeating one is back at the start
    action.setLoop(LoopOnce, 1)
    action.play()
  }
  try {
    for (let i = 0; i <= frames; i++) {
      const time = start + ((end - start) * i) / frames
      mixer.setTime(time)
      const matrix = matrixInScene(object, gltf.scene)
      const position = new Vector3().setFromMatrixPosition(matrix)
      const rotation = new Matrix4().extractRotation(matrix)
      const angles = new Euler().setFromRotationMatrix(rotation, 'YXZ')
      times.push(time)
      positions.push(position.toArray() as Vec3)
      directions.push(
        front.clone().transformDirection(rotation).toArray() as Vec3,
      )
      rolls.push(isCamera ? angles.z : -angles.z)
    }
  } finally {
    // Puts everything back where it was
    mixer.stopAllAction()
    mixer.uncacheRoot(gltf.scene)
  }

  const path = fitPath({times, positions, directions, rolls})
  if (!path) {
    throw new Error(
      `pathFromGLB(): "${name}" stays in one place in the file's animations.`,
    )
  }
  return path
}

function pathFromCurve(gltf: GLTFLike, name: string): PathInput {
  const object = find(gltf, name)
  const curve = readCurve(object.userData[CURVE_PROPERTY])
  if (!curve) {
    throw new Error(
      `pathFromGLB(): "${name}" has no curve in it. Turn on the Backstage paths add-on in Blender and export it again: https://backstage.unseen.co/docs/guide/manual/camera-paths#from-blender`,
    )
  }
  const matrix = matrixInScene(object, gltf.scene)
  // Blender has its z axis up
  const place = ([x, y, z]: Vec3) =>
    new Vector3(x, z, -y).applyMatrix4(matrix).toArray() as Vec3
  const points = curve.points.map((point, i) => {
    const [pos, before, after] = point.map(place)
    const relative = (to: Vec3 | undefined): Vec3 | undefined =>
      to && [to[0] - pos[0], to[1] - pos[1], to[2] - pos[2]]
    const [handleIn, handleOut] = [relative(before), relative(after)]
    return {
      id: `p${i + 1}`,
      pos,
      // One without a length has no direction to go in
      ...(handleIn && lengthOf(handleIn) > 1e-6 ? {in: handleIn} : {}),
      ...(handleOut && lengthOf(handleOut) > 1e-6 ? {out: handleOut} : {}),
    }
  })
  // Some people close a curve by putting its last point on the first
  const last = points[points.length - 1]
  const isClosed =
    points.length > 3 && distanceBetween(points[0].pos, last.pos) < 1e-5
  if (isClosed) {
    points.pop()
    if (last.in) points[0].in = last.in
  }
  return {points, closed: curve.closed === true || isClosed}
}

function readCurve(property: unknown): SavedCurve | undefined {
  let curve = property as SavedCurve | undefined
  if (typeof property === 'string') {
    try {
      curve = JSON.parse(property)
    } catch {
      return undefined
    }
  }
  const isVec3 = (v: unknown) =>
    Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
  return Array.isArray(curve?.points) &&
    curve.points.length > 1 &&
    curve.points.every(
      (p) => Array.isArray(p) && p.length > 0 && p.every(isVec3),
    )
    ? curve
    : undefined
}
