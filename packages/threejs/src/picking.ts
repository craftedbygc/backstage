import {Sphere, Vector3} from 'three'
import type {Camera, Object3D, Ray, Raycaster} from 'three'
import {isUnderHelperObject} from './debugObjects'

/** Pixel radius of the analytic pick sphere around cameras, lights and empties. */
export const ANALYTIC_PICK_RADIUS_PX = 10
/** Raycaster line / point threshold in screen pixels. */
export const LINE_PICK_THRESHOLD_PX = 4

export type PickHit = {object: Object3D; distance: number}

type GeometryLike = Object3D & {geometry?: unknown}

/** True when the object and every ancestor is visible. */
export function isVisibleInHierarchy(object: Object3D): boolean {
  let current: Object3D | null = object
  while (current) {
    if (!current.visible) return false
    current = current.parent
  }
  return true
}

function isRenderable(object: Object3D): boolean {
  const o = object as GeometryLike & {
    isMesh?: boolean
    isLine?: boolean
    isPoints?: boolean
    isSprite?: boolean
  }
  return Boolean(
    (o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.geometry,
  )
}

/** True when the subtree (helpers aside) has a mesh, line, points or sprite. */
export function hasRenderableGeometry(object: Object3D): boolean {
  if (isRenderable(object)) return true
  for (const child of object.children) {
    if (isUnderHelperObject(child)) continue
    if (hasRenderableGeometry(child)) return true
  }
  return false
}

/** World units covered by one screen pixel at `distance` from the camera. */
export function worldUnitsPerPixel(
  camera: Camera,
  distance: number,
  viewportHeight: number,
): number {
  const height = Math.max(viewportHeight, 1)
  const cam = camera as Camera & {
    isPerspectiveCamera?: boolean
    isOrthographicCamera?: boolean
    fov?: number
    top?: number
    bottom?: number
    zoom?: number
  }
  if (cam.isOrthographicCamera) {
    return (cam.top! - cam.bottom!) / (cam.zoom || 1) / height
  }
  const fov = ((cam.fov ?? 50) * Math.PI) / 180
  return (2 * Math.max(distance, 1e-6) * Math.tan(fov / 2)) / height
}

/**
 * Registered cameras, lights and empties can't be hit by a mesh raycast, so
 * they are tested as a small sphere around their world position instead.
 */
export function collectAnalyticCandidates(
  root: Object3D,
  options: {
    isRegistered: (object: Object3D) => boolean
    skip?: Object3D | null
  },
): Object3D[] {
  const candidates: Object3D[] = []
  const visit = (object: Object3D) => {
    if (isUnderHelperObject(object)) return
    if (
      object !== root &&
      options.isRegistered(object) &&
      object !== options.skip
    ) {
      const flags = object as Object3D & {isCamera?: boolean; isLight?: boolean}
      if (flags.isCamera || flags.isLight || !hasRenderableGeometry(object)) {
        candidates.push(object)
      }
    }
    for (const child of object.children) visit(child)
  }
  visit(root)
  return candidates
}

const _position = new Vector3()
const _sphere = new Sphere()

/** Analytic hits for `candidates`, distance measured along the ray. */
export function pickAnalytic(
  ray: Ray,
  candidates: Object3D[],
  camera: Camera,
  viewportHeight: number,
  layerSource?: {test(layers: Object3D['layers']): boolean},
): PickHit[] {
  const hits: PickHit[] = []
  for (const object of candidates) {
    if (!isVisibleInHierarchy(object)) continue
    if (layerSource && !layerSource.test(object.layers)) continue
    object.getWorldPosition(_position)
    const along = _position.clone().sub(ray.origin).dot(ray.direction)
    if (along <= 0) continue
    _sphere.center.copy(_position)
    _sphere.radius =
      ANALYTIC_PICK_RADIUS_PX *
      worldUnitsPerPixel(camera, along, viewportHeight)
    if (ray.distanceSqToPoint(_position) <= _sphere.radius * _sphere.radius) {
      hits.push({object, distance: along})
    }
  }
  return hits
}

/**
 * Mesh / line / point hits (hidden objects dropped) merged with analytic hits,
 * nearest first. The raycaster must already be set from the camera.
 */
export function collectPickHits(options: {
  raycaster: Raycaster
  scene: Object3D
  camera: Camera
  viewportHeight: number
  focusDistance: number
  isRegistered: (object: Object3D) => boolean
}): PickHit[] {
  const {raycaster, scene, camera, viewportHeight, focusDistance} = options

  const threshold =
    LINE_PICK_THRESHOLD_PX *
    worldUnitsPerPixel(camera, focusDistance, viewportHeight)
  raycaster.params.Line!.threshold = threshold
  raycaster.params.Points!.threshold = threshold
  raycaster.layers.mask = camera.layers.mask

  const hits: PickHit[] = raycaster
    .intersectObjects(scene.children, true)
    .filter((hit) => isVisibleInHierarchy(hit.object))
    .map((hit) => ({object: hit.object, distance: hit.distance}))

  const candidates = collectAnalyticCandidates(scene, {
    isRegistered: options.isRegistered,
    skip: camera,
  })
  hits.push(
    ...pickAnalytic(
      raycaster.ray,
      candidates,
      camera,
      viewportHeight,
      raycaster.layers,
    ),
  )

  return hits.sort((a, b) => a.distance - b.distance)
}
