import type {BufferGeometry, Texture} from 'three'
import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  Vector2,
} from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

type Point = [x: number, y: number]

/** Turns an outline on a lathe. */
const turned = (outline: Point[]): BufferGeometry =>
  new LatheGeometry(
    outline.map(([x, y]) => new Vector2(Math.max(x, 0), y)),
    128,
  )

/** Part of an ellipse around (0, y), from the first angle to the second. */
function curve(
  radius: number,
  height: number,
  y: number,
  from: number,
  to: number,
): Point[] {
  return Array.from({length: 49}, (_, i) => {
    const angle = ((from + (i / 48) * (to - from)) * Math.PI) / 180
    return [Math.cos(angle) * radius, y + Math.sin(angle) * height]
  })
}

function part(
  name: string,
  geometry: BufferGeometry,
  material: MeshPhysicalMaterial,
) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function paint(
  name: string,
  color: string,
  roughness: number,
  more: Partial<MeshPhysicalMaterial> = {},
) {
  const material = new MeshPhysicalMaterial({color, roughness})
  Object.assign(material, {name}, more)
  return material
}

/** A table lamp with a dome for a shade. There is one, and both scenes use it. */
export function createLamp() {
  const lamp = new Group()
  lamp.name = 'Lamp'
  const enamel = paint('Enamel', '#e2542b', 0.32, {
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  })
  const glass = paint('Glass', '#fff3df', 0.5, {
    emissive: new Color('#ffc37a'),
    emissiveIntensity: 0,
  })

  // Outside and inside of the dome, with a rounded edge between them.
  const shade = part(
    'Shade',
    turned(
      [
        ...curve(1.42, 1, 0.09, 90, 0).reverse(),
        ...curve(1.42, 1, 0.09, 0, 90),
        ...curve(1.34, 0.9, 0.09, 90, 0),
        ...curve(0.04, 0.05, 0.05, 180, 360).map(([x, y]): Point => [
          1.38 + x,
          y,
        ]),
      ].slice(49),
    ),
    enamel,
  )
  shade.position.y = 2.42

  const stem = part(
    'Stem',
    turned([
      [0, 0],
      [0.86, 0],
      ...curve(0.06, 0.06, 0.06, -90, 90).map(([x, y]): Point => [0.86 + x, y]),
      [0.4, 0.16],
      ...Array.from({length: 40}, (_, i): Point => {
        const t = i / 39
        return [0.2 + 0.2 * (1 - t) ** 5, 0.16 + t * 2.2]
      }),
      [0, 2.36],
    ]),
    enamel,
  )
  const bulb = part('Bulb', new SphereGeometry(0.44, 64, 48), glass)
  bulb.position.y = 2.5
  bulb.castShadow = false

  const light = new PointLight('#ffb066', 0, 14, 1.6)
  light.name = 'Lamp light'
  light.position.y = 2.2
  lamp.add(shade, stem, bulb, light)
  return lamp
}

export type RoomDesign = {
  name: string
  title: string
  subtitle: string
  wall: string
  ink: string
  sun: {color: string; intensity: number; position: [number, number, number]}
  ambience: number
  props: () => Mesh[]
}

const at = (mesh: Mesh, x: number, y: number, z: number, turn = 0) => {
  mesh.position.set(x, y, z)
  mesh.rotation.y = turn
  return mesh
}

export const rooms: RoomDesign[] = [
  {
    name: 'Day',
    title: 'Day',
    subtitle: 'The lamp is off',
    wall: '#dfd3c0',
    ink: '#3b2a1c',
    sun: {color: '#fff0d8', intensity: 3.4, position: [-5, 7, 5]},
    ambience: 0.7,
    props: () => [
      at(
        part(
          'Vase',
          turned([
            [0, 0],
            [0.34, 0],
            ...curve(0.62, 0.62, 0.6, -58, 62),
            [0.2, 1.3],
            [0.27, 1.62],
            [0.22, 1.62],
            [0.15, 1.3],
            [0.15, 1.1],
          ]),
          paint('Ceramic', '#f6f1e6', 0.55),
        ),
        1.95,
        0,
        0.95,
      ),
      at(
        part(
          'Orange',
          new SphereGeometry(0.34, 64, 48),
          paint('Peel', '#f39a2d', 0.45),
        ),
        -1.5,
        0.34,
        0.9,
      ),
    ],
  },
  {
    name: 'Night',
    title: 'Night',
    subtitle: 'The same lamp, switched on',
    wall: '#34406b',
    ink: '#e9e6f5',
    sun: {color: '#8fa6ff', intensity: 1.2, position: [5, 7, 4]},
    ambience: 0.3,
    props: () => [
      at(
        part(
          'Book',
          new RoundedBoxGeometry(1.5, 0.24, 1.05, 4, 0.04),
          paint('Cloth', '#4b67b8', 0.8),
        ),
        1.75,
        0.12,
        0.35,
        -0.3,
      ),
      at(
        part(
          'Small book',
          new RoundedBoxGeometry(1.2, 0.18, 0.86, 4, 0.04),
          paint('Linen', '#d8b48a', 0.85),
        ),
        1.7,
        0.33,
        0.35,
        0.1,
      ),
      at(
        part(
          'Cup',
          new CylinderGeometry(0.28, 0.22, 0.46, 64),
          paint('Glaze', '#6d8f86', 0.35),
        ),
        -1.5,
        0.23,
        0.95,
      ),
    ],
  },
]

/** A room: a table top that runs into the wall, its things and its sun. */
export function createRoom(design: RoomDesign, environment: Texture) {
  const scene = new Scene()
  scene.background = new Color(design.wall)
  scene.fog = new Fog(design.wall, 15, 28)
  scene.environment = environment
  scene.environmentIntensity = design.ambience

  const table = part(
    'Table',
    new PlaneGeometry(120, 120),
    paint('Table top', design.wall, 0.9),
  )
  table.rotation.x = -Math.PI / 2
  table.castShadow = false

  const sun = new DirectionalLight(design.sun.color, design.sun.intensity)
  sun.name = 'Sun'
  sun.position.set(...design.sun.position)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 6
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, {
    left: -5,
    right: 5,
    top: 6,
    bottom: -3,
    near: 1,
    far: 24,
  })

  const camera = new PerspectiveCamera(30, 1, 0.1, 60)
  scene.add(table, sun, ...design.props())
  return {scene, camera}
}

const degrees = Math.PI / 180

/** Puts the camera on a sphere around the lamp. */
export function orbitCamera(
  camera: PerspectiveCamera,
  v: {angle: number; height: number; distance: number; lookAt: number},
) {
  const [angle, height] = [v.angle * degrees, v.height * degrees]
  camera.position.set(
    Math.sin(angle) * Math.cos(height) * v.distance,
    v.lookAt + Math.sin(height) * v.distance,
    Math.cos(angle) * Math.cos(height) * v.distance,
  )
  camera.lookAt(0, v.lookAt, 0)
}
