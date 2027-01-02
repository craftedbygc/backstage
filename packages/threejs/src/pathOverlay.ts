import {CircleGeometry, Group, Matrix4, Mesh, Vector3} from 'three'
import type {Camera, MeshBasicMaterial, Object3D, Scene} from 'three'
import type {PathInView, PathTools} from '@unseenco/backstage/studio'
import {excludeFromMaterialOverride, markDevtoolsObject} from './debugObjects'
import {getObject3DForSheetObject} from './objectRegistry'
import {flatMaterial, screenViewOf, WideLine} from './pathShapes'

type Vec3 = [number, number, number]

/** Something of a path that can be dragged. `at` is in the world. */
export type PathHandle =
  | {type: 'point'; id: string; at: Vector3}
  | {type: 'handle'; id: string; side: 'in' | 'out'; at: Vector3}
  | {type: 'look'; id: string; at: Vector3}

const INK = 0x17181b
const WHITE = 0xffffff
const BLUE = 0x1769ff
const RED = 0xff4a26

type MarkerStyle = {
  /** Its radius on the screen, in px, with the outline. */
  radius: number
  outline: number
  fill: number
  stroke: number
}

/** Every one has an outline, so that it can be seen on any scene. */
const MARKERS = {
  point: {radius: 7, outline: 2.5, fill: WHITE, stroke: BLUE},
  selectedPoint: {radius: 8.5, outline: 2.5, fill: BLUE, stroke: WHITE},
  handle: {radius: 5.5, outline: 2, fill: WHITE, stroke: BLUE},
  look: {radius: 10, outline: 3.5, fill: RED, stroke: WHITE},
  selectedLook: {radius: 11.5, outline: 3.5, fill: BLUE, stroke: WHITE},
  camera: {radius: 6.5, outline: 2, fill: RED, stroke: WHITE},
} satisfies Record<string, MarkerStyle>

const SAMPLES_PER_SEGMENT = 32
/** Above everything in the scene, the markers above the lines. */
const LINE_ORDER = 9000
const MARKER_ORDER = 9010

/** What the paths are relative to: the parent of what moves along them. */
export function pathToWorld(view: PathInView): Matrix4 {
  const parent = view.host && getObject3DForSheetObject(view.host)?.parent
  if (!parent) return new Matrix4()
  parent.updateWorldMatrix(true, false)
  return parent.matrixWorld.clone()
}

const isInScene = (object: Object3D, scene: Scene): boolean => {
  let current: Object3D | null = object
  while (current && current !== scene) current = current.parent
  return current === scene
}

/**
 * Whether a path is about this scene. One that nothing moves along could be for
 * any scene, so it always is.
 */
export function isPathOfScene(
  view: PathInView,
  scene: Scene,
  camera: Camera,
): boolean {
  const object = view.host && getObject3DForSheetObject(view.host)
  // A camera doesn't have to be in the scene it films
  return !object || object === camera || isInScene(object, scene)
}

/**
 * Draws the paths that are being worked on, with their points and handles.
 *
 * It draws them again on every move of the playhead, and uses the same meshes
 * each time. `WebGPURenderer` keeps what it made for a mesh, with its buffers,
 * until the mesh's material is disposed of. The materials are shared here, so a
 * mesh that is thrown away would stay in memory.
 */
export class PathOverlay {
  readonly group = new Group()
  /** What can be dragged, by path. */
  readonly handles = new Map<string, PathHandle[]>()
  /** The lines in the world, by path: `count` samples for each segment. */
  readonly lines = new Map<string, Vector3[]>()

  private readonly disc = new CircleGeometry(1, 32)
  private readonly diamond = new CircleGeometry(1, 4)
  private readonly materials = new Map<string, MeshBasicMaterial>()
  /** All that were ever needed at once. Those after `lineCount` are hidden. */
  private readonly wideLines: WideLine[] = []
  private lineCount = 0
  /** The same for these and `markerCount`. */
  private readonly markers: Array<{mesh: Mesh; radius: number}> = []
  private markerCount = 0
  private lastView: Parameters<PathOverlay['update']> | undefined

  constructor(private readonly maths: PathTools['maths']) {
    this.group.name = 'Backstage paths'
    markDevtoolsObject(this.group)
  }

  draw(views: PathInView[]): void {
    this.lineCount = 0
    this.markerCount = 0
    this.handles.clear()
    this.lines.clear()
    for (const view of views) this.drawPath(view)
    this.wideLines.forEach(({mesh}, i) => (mesh.visible = i < this.lineCount))
    this.markers.forEach(({mesh}, i) => (mesh.visible = i < this.markerCount))
    excludeFromMaterialOverride(this.group)
    // It may be rendered before the next update
    if (this.lastView && views.length > 0) this.update(...this.lastView)
  }

  /** Turns everything to the camera, and keeps it the same size on the screen. */
  update(camera: Camera, viewportHeight: number): void {
    this.lastView = [camera, viewportHeight]
    const view = screenViewOf(camera, viewportHeight)
    for (const line of this.wideLines.slice(0, this.lineCount)) {
      line.update(view)
    }
    for (const {mesh, radius} of this.markers.slice(0, this.markerCount)) {
      mesh.quaternion.copy(view.quaternion)
      mesh.scale.setScalar(radius * view.unitsAt(mesh.position))
    }
  }

  dispose(): void {
    this.draw([])
    this.group.removeFromParent()
    this.group.clear()
    for (const line of this.wideLines) line.dispose()
    this.disc.dispose()
    this.diamond.dispose()
    for (const material of this.materials.values()) material.dispose()
  }

  private drawPath(view: PathInView): void {
    const {path, selected, time} = view
    const {getPathSampler, handlesOf, listLookKeys} = this.maths
    const sampler = getPathSampler(path)
    const toWorld = pathToWorld(view)
    const world = (v: Vec3) => new Vector3(...v).applyMatrix4(toWorld)
    const handles: PathHandle[] = []

    const {segments, distanceOf, positionAt} = sampler.curve
    const line = segments.flatMap((_, segment) =>
      Array.from({length: SAMPLES_PER_SEGMENT}, (_, i) =>
        world(positionAt(distanceOf({segment, k: i / SAMPLES_PER_SEGMENT}))),
      ),
    )
    line.push(world(positionAt(sampler.curve.length)))
    this.lines.set(view.id, line)
    this.addLine(line, 5, WHITE, 0.75)
    // Opaque: `WebGPURenderer` mixes colours differently, which makes it grey
    this.addLine(line, 2, INK)

    for (const {key, time: keyTime} of listLookKeys(path)) {
      if (key.to.type !== 'point') continue
      const at = world(key.to.pos)
      const isSelected = selected?.type === 'look' && selected.id === key.id
      if (isSelected) {
        this.addLine([world(sampler.positionAt(keyTime)), at], 1.5, BLUE)
      }
      this.addMarker(
        at,
        isSelected ? MARKERS.selectedLook : MARKERS.look,
        this.diamond,
      )
      handles.push({type: 'look', id: key.id, at})
    }

    for (const {id, pos} of path.points) {
      const isSelected = selected?.type === 'point' && selected.id === id
      const at = world(pos)
      this.addMarker(at, isSelected ? MARKERS.selectedPoint : MARKERS.point)
      handles.push({type: 'point', id, at})
      if (!isSelected) continue
      const ends = handlesOf(path, id)
      for (const side of ['in', 'out'] as const) {
        const handle = ends[side]
        if (!handle) continue
        const end = world([
          pos[0] + handle[0],
          pos[1] + handle[1],
          pos[2] + handle[2],
        ])
        this.addLine([at, end], 1.5, BLUE)
        this.addMarker(end, MARKERS.handle)
        handles.push({type: 'handle', id, side, at: end})
      }
    }
    this.handles.set(view.id, handles)
    if (time !== undefined) {
      this.addMarker(world(sampler.positionAt(time)), MARKERS.camera)
    }
  }

  private addLine(
    points: Vector3[],
    width: number,
    color: number,
    opacity?: number,
  ): void {
    const material = this.material(color, opacity)
    const existing = this.wideLines[this.lineCount]
    if (existing) {
      existing.set(points, width, material)
    } else {
      const line = new WideLine(points, width, material)
      line.mesh.renderOrder = LINE_ORDER + this.lineCount / 1000
      this.group.add(line.mesh)
      this.wideLines.push(line)
    }
    this.lineCount++
  }

  private addMarker(
    at: Vector3,
    {radius, outline, fill, stroke}: MarkerStyle,
    geometry = this.disc,
  ): void {
    for (const [size, color] of [
      [radius, stroke],
      [radius - outline, fill],
    ]) {
      const material = this.material(color)
      let marker = this.markers[this.markerCount]
      if (marker) {
        marker.mesh.geometry = geometry
        marker.mesh.material = material
        marker.radius = size
      } else {
        const mesh = markDevtoolsObject(new Mesh(geometry, material))
        mesh.renderOrder = MARKER_ORDER + this.markerCount / 1000
        this.group.add(mesh)
        marker = {mesh, radius: size}
        this.markers.push(marker)
      }
      marker.mesh.position.copy(at)
      this.markerCount++
    }
  }

  private material(color: number, opacity = 1): MeshBasicMaterial {
    const key = `${color} ${opacity}`
    let material = this.materials.get(key)
    if (!material) {
      material = flatMaterial(color, opacity)
      this.materials.set(key, material)
    }
    return material
  }
}

export type PathHit = {
  viewId: string
  handle: PathHandle | {type: 'line'; segment: number; k: number; at: Vector3}
}

const HANDLE_REACH_PX = 10
const LINE_REACH_PX = 6

/** What of the paths is at a place on the canvas, in its CSS px. */
export function pickPath(
  overlay: Pick<PathOverlay, 'handles' | 'lines'>,
  camera: Camera,
  size: {width: number; height: number},
  x: number,
  y: number,
): PathHit | undefined {
  const toScreen = (at: Vector3) => {
    const p = at.clone().project(camera)
    return {
      x: ((p.x + 1) / 2) * size.width,
      y: ((1 - p.y) / 2) * size.height,
      isVisible: p.z > -1 && p.z < 1,
    }
  }

  const best: {hit?: PathHit; distance: number} = {distance: Infinity}
  const offer = (hit: PathHit, distance: number) => {
    if (distance < best.distance) Object.assign(best, {hit, distance})
  }
  for (const [viewId, handles] of overlay.handles) {
    for (const handle of handles) {
      const p = toScreen(handle.at)
      const distance = Math.hypot(p.x - x, p.y - y)
      if (p.isVisible && distance <= HANDLE_REACH_PX) {
        offer({viewId, handle}, distance)
      }
    }
  }
  if (best.hit) return best.hit

  for (const [viewId, line] of overlay.lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = toScreen(line[i])
      const b = toScreen(line[i + 1])
      if (!a.isVisible || !b.isVisible) continue
      const [dx, dy] = [b.x - a.x, b.y - a.y]
      const size2 = dx * dx + dy * dy
      const along =
        size2 > 0
          ? Math.min(Math.max(((x - a.x) * dx + (y - a.y) * dy) / size2, 0), 1)
          : 0
      const distance = Math.hypot(a.x + along * dx - x, a.y + along * dy - y)
      if (distance > LINE_REACH_PX) continue
      const segment = Math.floor(i / SAMPLES_PER_SEGMENT)
      offer(
        {
          viewId,
          handle: {
            type: 'line',
            segment,
            k:
              (i - segment * SAMPLES_PER_SEGMENT + along) / SAMPLES_PER_SEGMENT,
            at: line[i].clone().lerp(line[i + 1], along),
          },
        },
        distance,
      )
    }
  }
  return best.hit
}
