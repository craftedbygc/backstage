import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three'
import type {Camera} from 'three'
import {markDevtoolsObject} from './debugObjects'
import {worldUnitsPerPixel} from './picking'

/** Drawn on top of the scene, in the colours it is given. */
export const flatMaterial = (color: number, opacity = 1): MeshBasicMaterial =>
  new MeshBasicMaterial({
    color,
    opacity,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })

/** What is needed of a camera to draw shapes that have a size in px. */
export type ScreenView = {
  isOrthographic: boolean
  position: Vector3
  forward: Vector3
  quaternion: Quaternion
  /** World units per px at a place. */
  unitsAt: (at: Vector3) => number
}

export function screenViewOf(
  camera: Camera,
  viewportHeight: number,
): ScreenView {
  const {isOrthographicCamera, near = 0} = camera as Camera & {
    isOrthographicCamera?: boolean
    near?: number
  }
  const position = camera.getWorldPosition(new Vector3())
  const forward = camera.getWorldDirection(new Vector3())
  const toPlace = new Vector3()
  return {
    isOrthographic: isOrthographicCamera === true,
    position,
    forward,
    quaternion: camera.getWorldQuaternion(new Quaternion()),
    unitsAt: (at) =>
      worldUnitsPerPixel(
        camera,
        Math.max(toPlace.subVectors(at, position).dot(forward), near),
        viewportHeight,
      ),
  }
}

/**
 * A line with a width in px. WebGL draws lines 1 px wide, and three's own wide
 * lines are other classes for `WebGPURenderer`. This is a strip of triangles that
 * is turned to the camera, which both draw with a plain material.
 */
export class WideLine {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private readonly positions: BufferAttribute

  constructor(
    private readonly points: readonly Vector3[],
    private readonly width: number,
    material: MeshBasicMaterial,
  ) {
    this.positions = new BufferAttribute(
      new Float32Array(points.length * 2 * 3),
      3,
    )
    const index: number[] = []
    for (let i = 0; i < (points.length - 1) * 2; i += 2) {
      index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.positions)
    geometry.setIndex(index)
    this.mesh = markDevtoolsObject(new Mesh(geometry, material))
    this.mesh.frustumCulled = false
  }

  update(view: ScreenView): void {
    const {points, positions, width} = this
    const along = new Vector3()
    const toPlace = new Vector3()
    const side = new Vector3()
    const lastSide = new Vector3()
    points.forEach((at, i) => {
      along.subVectors(
        points[Math.min(i + 1, points.length - 1)],
        points[Math.max(i - 1, 0)],
      )
      if (view.isOrthographic) toPlace.copy(view.forward)
      else toPlace.subVectors(at, view.position)
      side.crossVectors(along.normalize(), toPlace.normalize())
      // It goes straight to or from the camera here
      if (side.lengthSq() < 1e-10) side.copy(lastSide)
      side.normalize()
      if (side.dot(lastSide) < 0) side.negate()
      lastSide.copy(side)

      side.multiplyScalar((width / 2) * view.unitsAt(at))
      positions.setXYZ(i * 2, at.x + side.x, at.y + side.y, at.z + side.z)
      positions.setXYZ(i * 2 + 1, at.x - side.x, at.y - side.y, at.z - side.z)
    })
    positions.needsUpdate = true
  }

  dispose(): void {
    this.mesh.geometry.dispose()
  }
}
