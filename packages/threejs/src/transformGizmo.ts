import {
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import type {
  BufferGeometry,
  Camera,
  Intersection,
  LineBasicMaterial,
  Material,
  Raycaster,
} from 'three'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {excludeFromMaterialOverride, markDevtoolsObject} from './debugObjects'
import {flatMaterial} from './pathShapes'

/**
 * How the gizmo looks and where it can be grabbed. Three's `TransformControls`
 * still does the maths, the events and the placing: it finds handles by the name
 * of their axis, so ours take the place of its own.
 */

type Mode = 'translate' | 'rotate' | 'scale'
type AxisName = 'X' | 'Y' | 'Z'
type Vec3 = [number, number, number]

/**
 * Red, green and blue as everywhere in 3D, but softer. Green is much lighter
 * than red, which keeps them apart for people who can't see the difference in hue.
 */
export const GIZMO_COLORS = {
  X: 0xf0476a,
  Y: 0x9bd83c,
  Z: 0x3f8cff,
  /** Handles that aren't about one axis. */
  neutral: 0xffffff,
  /** Under the pointer, or being dragged. */
  hot: 0xffc83d,
  /** Around every handle, so that it can be seen on any scene. */
  outline: 0x17181b,
  guide: 0x8a8d96,
}

const FADED_OPACITY = 0.18
const OUTLINE_OPACITY = 0.6
/** Above everything in the scene, and above the camera paths. */
const RENDER_ORDER = 9100

// In the gizmo's own units: one is about 190 px on a canvas 800 px high
const LINE = 0.007
const HOT_LINE = 0.0115
const OUTLINE = 0.0075
const CENTER_RADIUS = 0.095
const SHAFT_START = CENTER_RADIUS + 0.035
const SHAFT_END = 0.6
const PLANE_AT = 0.27
const PLANE_SIZE = 0.13
const ARC_RADIUS = 0.5
const VIEW_RING_RADIUS = 0.64

/** On a lower canvas than this, handles get bigger so they stay easy to hit. */
const FULL_SIZE_HEIGHT = 700
const MAX_ENLARGEMENT = 1.6

export function gizmoEnlargement(canvasHeight: number): number {
  if (!(canvasHeight > 0)) return 1
  return Math.min(Math.max(FULL_SIZE_HEIGHT / canvasHeight, 1), MAX_ENLARGEMENT)
}

export type HandleLook = 'idle' | 'hot' | 'faded'

/** `axis` is what `TransformControls` has under the pointer or in a drag. */
export function handleLook(
  name: string,
  axis: string | null,
  isDragging: boolean,
): HandleLook {
  if (!axis) return 'idle'
  if (name === axis) return 'hot'
  if (!isDragging) return 'idle'
  // Dragging a plane keeps its two axes, dragging the centre keeps them all
  return [...name].every((letter) => axis.includes(letter)) ? 'idle' : 'faded'
}

const UNITS: Record<AxisName, Vector3> = {
  X: new Vector3(1, 0, 0),
  Y: new Vector3(0, 1, 0),
  Z: new Vector3(0, 0, 1),
}
const isAxisName = (name: string): name is AxisName => name in UNITS

/** The axis a plane handle is square to, whose colour it has. */
const PLANE_NORMALS: Record<string, AxisName> = {XY: 'Z', YZ: 'X', XZ: 'Y'}

const colorOf = (name: string): number =>
  GIZMO_COLORS[isAxisName(name) ? name : (PLANE_NORMALS[name] ?? 'neutral')]

// ---------------------------------------------------------------------------
// Shapes. `grow` makes them thicker, by the same amount on every side.
// ---------------------------------------------------------------------------

type Shape = (grow: number, isHot: boolean) => BufferGeometry

/** Turns what was built along Y to point along an axis. */
function alongAxis(geometry: BufferGeometry, axis: AxisName): BufferGeometry {
  if (axis === 'X') geometry.rotateZ(-Math.PI / 2)
  if (axis === 'Z') geometry.rotateX(Math.PI / 2)
  return geometry
}

const shaft =
  (axis: AxisName): Shape =>
  (grow, isHot) => {
    const radius = (isHot ? HOT_LINE : LINE) + grow
    const length = SHAFT_END - SHAFT_START + grow * 2
    return alongAxis(
      new CylinderGeometry(radius, radius, length, 8).translate(
        0,
        (SHAFT_START + SHAFT_END) / 2,
        0,
      ),
      axis,
    )
  }

const arrowHead =
  (axis: AxisName): Shape =>
  (grow, isHot) => {
    const radius = (isHot ? 0.052 : 0.044) + grow
    // The sides of a cone are at an angle, so its tip has to go further out
    const height = 0.14 + grow * 4
    return alongAxis(
      new ConeGeometry(radius, height, 20).translate(
        0,
        SHAFT_END - grow + height / 2,
        0,
      ),
      axis,
    )
  }

const boxHead =
  (axis: AxisName): Shape =>
  (grow, isHot) => {
    const size = (isHot ? 0.095 : 0.08) + grow * 2
    return alongAxis(
      new BoxGeometry(size, size, size).translate(0, SHAFT_END + 0.04, 0),
      axis,
    )
  }

/** Turns what was built in the XY plane to lie in another one. */
function inPlane(geometry: BufferGeometry, name: string): BufferGeometry {
  if (name === 'YZ') geometry.rotateY(-Math.PI / 2)
  if (name === 'XZ') geometry.rotateX(Math.PI / 2)
  return geometry
}

const square =
  (name: string): Shape =>
  (grow, isHot) => {
    const size = PLANE_SIZE + (isHot ? 0.015 : 0) + grow * 2
    return inPlane(
      new PlaneGeometry(size, size).translate(PLANE_AT, PLANE_AT, 0),
      name,
    )
  }

/** Flat, and turned to the camera by its handle. */
const circle =
  (radius: number, width = LINE): Shape =>
  (grow, isHot) => {
    const half = (isHot ? HOT_LINE : width) + grow
    return new RingGeometry(radius - half, radius + half, 64)
  }

/** Half a ring, which `TransformControls` turns so that it is on the near side. */
function halfRing(
  axis: AxisName,
  tube: number,
  isFarSide: boolean,
): BufferGeometry {
  // Around X, on the side of +Z
  const geometry = new TorusGeometry(ARC_RADIUS, tube, 8, 48, Math.PI)
    .rotateX(Math.PI / 2)
    .rotateZ(Math.PI / 2)
  // Three has the near side of Z on +X, and that of X and Y on +Z
  if (axis === 'Y') geometry.rotateZ(Math.PI / 2)
  if (axis === 'Z') geometry.rotateY(Math.PI / 2)
  if (isFarSide) {
    const half = {X: 'rotateX', Y: 'rotateY', Z: 'rotateZ'} as const
    geometry[half[axis]](Math.PI)
  }
  return geometry
}

const arc =
  (axis: AxisName, isFarSide = false): Shape =>
  (grow, isHot) =>
    halfRing(axis, (isHot ? HOT_LINE : LINE) + grow, isFarSide)

// ---------------------------------------------------------------------------
// Handles
// ---------------------------------------------------------------------------

type View = {
  /** From the gizmo to the camera. */
  eye: Vector3
  /** Which way the axes point. */
  directionOf: (axis: AxisName) => Vector3
  enlargement: () => number
}

const lookMatrix = new Matrix4()
const ORIGIN = new Vector3()

/** A ring seen from right above has no far side. */
const FACES_CAMERA = 0.97

function placeHandle(handle: Object3D, view: View): void {
  handle.scale.multiplyScalar(view.enlargement())
  if (handle.name === 'XYZ') {
    handle.quaternion.setFromRotationMatrix(
      lookMatrix.lookAt(view.eye, ORIGIN, UNITS.Y),
    )
  }
}

const facesCamera = (axis: AxisName, view: View) =>
  Math.abs(view.directionOf(axis).dot(view.eye)) > FACES_CAMERA

type PartOptions = {
  /** While it isn't hot. */
  opacity?: number
  /** No outline, for what is inside of another part. */
  isPlain?: boolean
  /** Hidden until the handle is hot, and see-through then too. */
  onlyHot?: boolean
  /** Shown only when the whole ring faces the camera. */
  isFarSide?: boolean
}

/** What is drawn for one axis. Three places it; the meshes are its children. */
class Handle extends Object3D {
  /** Three colours this one, which nothing uses. */
  readonly material = new MeshBasicMaterial()
  private readonly fill: MeshBasicMaterial
  private readonly outline = flatMaterial(GIZMO_COLORS.outline)
  private readonly parts: Array<{
    mesh: Mesh<BufferGeometry, MeshBasicMaterial>
    geometries: Record<'idle' | 'hot', BufferGeometry>
    options: PartOptions
  }> = []
  private look: HandleLook = 'idle'

  constructor(
    name: string,
    private readonly view: View,
  ) {
    super()
    this.name = name
    this.fill = flatMaterial(colorOf(name))
  }

  /** Outlines are drawn first, so that they are around the parts together. */
  addShape(shape: Shape, options: PartOptions = {}): this {
    if (!options.isPlain) this.addPart(shape, OUTLINE, this.outline, options)
    const material =
      options.opacity === undefined ? this.fill : this.fill.clone()
    this.addPart(shape, 0, material, options)
    return this
  }

  private addPart(
    shape: Shape,
    grow: number,
    material: MeshBasicMaterial,
    options: PartOptions,
  ): void {
    const geometries = {idle: shape(grow, false), hot: shape(grow, true)}
    const mesh = new Mesh(geometries.idle, material)
    this.parts.push({mesh, geometries, options})
    this.add(mesh)
  }

  setLook(look: HandleLook): void {
    this.look = look
    const isHot = look === 'hot'
    const opacity = look === 'faded' ? FADED_OPACITY : 1
    this.outline.opacity = OUTLINE_OPACITY * opacity
    for (const {mesh, geometries, options} of this.parts) {
      mesh.geometry = isHot ? geometries.hot : geometries.idle
      if (mesh.material === this.outline) continue
      mesh.material.color.set(isHot ? GIZMO_COLORS.hot : colorOf(this.name))
      const own = isHot && !options.onlyHot ? 1 : (options.opacity ?? 1)
      mesh.material.opacity = own * opacity
    }
  }

  override updateMatrixWorld(force?: boolean): void {
    const {name, view} = this
    placeHandle(this, view)
    const isRingFacing = isAxisName(name) && facesCamera(name, view)
    this.parts.forEach(({mesh, options}, i) => {
      const isOutline = mesh.material === this.outline
      mesh.renderOrder = this.order() + (isOutline ? 0 : 0.5) + i / 1000
      mesh.visible =
        (!options.onlyHot || this.look === 'hot') &&
        (!options.isFarSide || isRingFacing)
    })
    super.updateMatrixWorld(force)
  }

  /** Axes that point to the camera go over the ones that point away. */
  private order(): number {
    const {name, view} = this
    if (!isAxisName(name)) {
      return RENDER_ORDER + (name in PLANE_NORMALS || name === 'E' ? 0 : 20)
    }
    const nearness = (axis: AxisName) => view.directionOf(axis).dot(view.eye)
    const own = nearness(name)
    const names = Object.keys(UNITS) as AxisName[]
    return RENDER_ORDER + 10 + names.filter((n) => nearness(n) < own).length
  }

  dispose(): void {
    this.material.dispose()
    this.outline.dispose()
    this.fill.dispose()
    for (const {mesh, geometries} of this.parts) {
      geometries.idle.dispose()
      geometries.hot.dispose()
      mesh.material.dispose()
    }
  }
}

/** Where a handle can be grabbed: wider than it looks. Never drawn. */
class GrabArea extends Mesh<BufferGeometry, MeshBasicMaterial> {
  constructor(
    name: string,
    geometry: BufferGeometry,
    private readonly view: View,
    private readonly options: {isFarSide?: boolean} = {},
  ) {
    super(geometry, new MeshBasicMaterial())
    this.name = name
  }

  override updateMatrixWorld(force?: boolean): void {
    const {name, view} = this
    placeHandle(this, view)
    if (this.options.isFarSide && isAxisName(name)) {
      this.visible &&= facesCamera(name, view)
    }
    super.updateMatrixWorld(force)
  }

  override raycast(raycaster: Raycaster, intersects: Intersection[]): void {
    const hits: Intersection[] = []
    super.raycast(raycaster, hits)
    // The nearest wins, and an axis that points to the camera is over the centre
    if (this.name.startsWith('XYZ')) for (const hit of hits) hit.distance /= 1e3
    intersects.push(...hits)
  }

  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }
}

const AXES: AxisName[] = ['X', 'Y', 'Z']
const PLANES = Object.keys(PLANE_NORMALS)

function buildHandles(mode: Mode, view: View): Handle[] {
  const handle = (name: string) => new Handle(name, view)
  const center = handle(mode === 'rotate' ? 'XYZE' : 'XYZ')
    .addShape(() => new CircleGeometry(CENTER_RADIUS, 48), {
      opacity: 0.35,
      isPlain: true,
      onlyHot: true,
    })
    .addShape(circle(CENTER_RADIUS))

  if (mode === 'rotate') {
    return [
      handle('E').addShape(circle(VIEW_RING_RADIUS, LINE * 0.6), {
        opacity: 0.7,
      }),
      ...AXES.map((axis) =>
        handle(axis)
          .addShape(arc(axis))
          .addShape(arc(axis, true), {isFarSide: true}),
      ),
      center,
    ]
  }
  const head = mode === 'translate' ? arrowHead : boxHead
  return [
    ...PLANES.map((name) =>
      handle(name).addShape(square(name), {opacity: 0.8}),
    ),
    ...AXES.map((axis) =>
      handle(axis).addShape(shaft(axis)).addShape(head(axis)),
    ),
    center,
  ]
}

function buildGrabAreas(mode: Mode, view: View): GrabArea[] {
  const center = new GrabArea(
    mode === 'rotate' ? 'XYZE' : 'XYZ',
    new SphereGeometry(CENTER_RADIUS + 0.03, 16, 12),
    view,
  )
  if (mode === 'rotate') {
    return [
      new GrabArea('E', new TorusGeometry(VIEW_RING_RADIUS, 0.06, 6, 48), view),
      ...AXES.flatMap((axis) => [
        new GrabArea(axis, halfRing(axis, 0.07, false), view),
        new GrabArea(axis, halfRing(axis, 0.07, true), view, {isFarSide: true}),
      ]),
      center,
    ]
  }
  const end = SHAFT_END + 0.19
  return [
    ...PLANES.map(
      (name) =>
        new GrabArea(
          name,
          inPlane(
            new BoxGeometry(
              PLANE_SIZE + 0.06,
              PLANE_SIZE + 0.06,
              0.01,
            ).translate(PLANE_AT, PLANE_AT, 0),
            name,
          ),
          view,
        ),
    ),
    ...AXES.map(
      (axis) =>
        new GrabArea(
          axis,
          alongAxis(
            new CylinderGeometry(0.1, 0.06, end - SHAFT_START, 8).translate(
              0,
              (SHAFT_START + end) / 2,
              0,
            ),
            axis,
          ),
          view,
        ),
    ),
    center,
  ]
}

// ---------------------------------------------------------------------------
// Putting them into `TransformControls`
// ---------------------------------------------------------------------------

/** The part of `TransformControls` that has its handles, by mode. */
type HandleGroups = Object3D & {
  gizmo: Record<Mode, Object3D>
  picker: Record<Mode, Object3D>
  helper: Record<Mode, Object3D>
}

const MODES: Mode[] = ['translate', 'rotate', 'scale']

function findHandleGroups(helper: Object3D): HandleGroups | undefined {
  return helper.children.find((child): child is HandleGroups => {
    const {gizmo, picker, helper: guides} = child as Partial<HandleGroups>
    return MODES.every(
      (mode) => gizmo?.[mode] && picker?.[mode] && guides?.[mode],
    )
  })
}

const disposeAll = (objects: Object3D[]) => {
  for (const object of objects) {
    const {geometry, material} = object as Partial<Mesh>
    geometry?.dispose()
    for (const entry of [material].flat()) entry?.dispose()
  }
}

/** The long lines that show where a drag can go. */
function styleGuides(groups: HandleGroups): {
  setAxis: (axis: string | null) => void
  dispose: () => void
} {
  const materials = new Set<Material>()
  const axisMaterials: LineBasicMaterial[] = []
  for (const mode of MODES) {
    for (const guide of groups.helper[mode].children as Mesh[]) {
      const material = (guide.material as LineBasicMaterial).clone()
      material.color.set(
        isAxisName(guide.name) ? GIZMO_COLORS[guide.name] : GIZMO_COLORS.guide,
      )
      material.opacity = 0.8
      guide.material = material
      materials.add(material)
      if (guide.name === 'AXIS') axisMaterials.push(material)
    }
  }
  return {
    setAxis(axis) {
      const color = axis && isAxisName(axis) ? axis : 'guide'
      for (const material of axisMaterials) {
        material.color.set(GIZMO_COLORS[color])
      }
    },
    dispose: () => materials.forEach((material) => material.dispose()),
  }
}

export type TransformGizmo = {
  controls: TransformControls
  /** What to add to the scene. */
  helper: Object3D
  dispose: () => void
}

/** `TransformControls` with Studio's handles, for objects and camera paths. */
export function createTransformGizmo(
  camera: Camera,
  element: HTMLElement,
): TransformGizmo {
  const controls = new TransformControls(camera, element)
  const helper: Object3D = controls.getHelper()
  const groups = findHandleGroups(helper)
  let disposeHandles = () => {}

  if (groups) {
    const direction = new Vector3()
    const view: View = {
      eye: (controls as unknown as {eye: Vector3}).eye,
      directionOf(axis) {
        direction.copy(UNITS[axis])
        const isLocal = controls.mode === 'scale' || controls.space === 'local'
        return isLocal
          ? direction.applyQuaternion(
              (controls as unknown as {worldQuaternion: Object3D['quaternion']})
                .worldQuaternion,
            )
          : direction
      },
      enlargement: () => gizmoEnlargement(element.clientHeight),
    }
    const handles: Handle[] = []
    const areas: GrabArea[] = []
    for (const mode of MODES) {
      for (const [group, own] of [
        [groups.gizmo[mode], buildHandles(mode, view)],
        [groups.picker[mode], buildGrabAreas(mode, view)],
      ] as const) {
        disposeAll(group.children)
        group.clear()
        group.add(...own)
      }
      handles.push(...(groups.gizmo[mode].children as Handle[]))
      areas.push(...(groups.picker[mode].children as GrabArea[]))
    }
    const guides = styleGuides(groups)

    const updateLooks = () => {
      const {axis, dragging} = controls
      for (const handle of handles) {
        handle.setLook(handleLook(handle.name, axis, dragging))
      }
      guides.setAxis(axis)
    }
    updateLooks()
    controls.addEventListener('axis-changed', updateLooks)
    controls.addEventListener('dragging-changed', updateLooks)
    disposeHandles = () => {
      controls.removeEventListener('axis-changed', updateLooks)
      controls.removeEventListener('dragging-changed', updateLooks)
      for (const own of [...handles, ...areas]) own.dispose()
      guides.dispose()
    }
  } else {
    // A later three that is built differently: its own handles, in our colours
    const {X, Y, Z, hot} = GIZMO_COLORS
    controls.setColors(new Color(X), new Color(Y), new Color(Z), new Color(hot))
  }

  markDevtoolsObject(helper)
  excludeFromMaterialOverride(helper)

  return {
    controls,
    helper,
    dispose() {
      controls.detach()
      helper.removeFromParent()
      disposeHandles()
      controls.dispose()
    },
  }
}
