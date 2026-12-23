import type {BufferGeometry, Texture} from 'three'
import {
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Fog,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  Vector2,
} from 'three'

/** A stone turned on a lathe: a disc with a full, rounded edge. */
function stone(radius: number, height: number): BufferGeometry {
  const half = height / 2
  const profile = [new Vector2(0, -half)]
  for (let i = 0; i <= 32; i++) {
    const angle = -Math.PI / 2 + (i / 32) * Math.PI
    profile.push(
      new Vector2(
        radius - half + Math.cos(angle) * half,
        Math.sin(angle) * half,
      ),
    )
  }
  profile.push(new Vector2(0, half))
  return new LatheGeometry(profile, 128)
}

/** A round arch with a thickness and soft edges, standing on y = 0. */
function arch(radius: number, width: number, leg: number): BufferGeometry {
  const inner = radius - width
  const shape = new Shape()
  shape.moveTo(-radius, 0)
  shape.lineTo(-radius, leg)
  shape.absarc(0, leg, radius, Math.PI, 0, true)
  shape.lineTo(radius, 0)
  shape.lineTo(inner, 0)
  shape.lineTo(inner, leg)
  shape.absarc(0, leg, inner, 0, Math.PI, false)
  shape.lineTo(-inner, 0)
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.72,
    curveSegments: 64,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelOffset: -0.05,
    bevelSegments: 6,
  })
  return geometry.translate(0, 0, -0.36)
}

type PieceDesign = {
  name: string
  color: string
  geometry: BufferGeometry
  position: [x: number, y: number, z: number]
}

export type StudyDesign = {
  name: string
  title: string
  subtitle: string
  background: string
  ink: string
  /** Of the pieces: how matt they are. */
  roughness: number
  clearcoat: number
  pieces: PieceDesign[]
}

const stones: PieceDesign[] = (() => {
  const sizes: Array<[string, number, number, string, number]> = [
    ['Base', 1.75, 0.62, '#b2452a', 0],
    ['Second', 1.32, 0.54, '#d9683c', 0.12],
    ['Third', 1.5, 0.4, '#e8a06a', -0.1],
    ['Fourth', 0.92, 0.6, '#8f2f22', 0.08],
    ['Top', 0.56, 0.72, '#f1d3b0', 0],
  ]
  let y = 0
  return sizes.map(([name, radius, height, color, x]) => {
    const piece: PieceDesign = {
      name,
      color,
      geometry: stone(radius, height),
      position: [x, y + height / 2, 0],
    }
    y += height
    return piece
  })
})()

const arches: PieceDesign[] = (
  [
    ['Outer', 1.95, '#1f3f8f', 0],
    ['Second', 1.57, '#4f7fd6', 0.16],
    ['Third', 1.19, '#a9c4f2', -0.12],
    ['Fourth', 0.81, '#f2efe6', 0.2],
    ['Inner', 0.43, '#e9b949', 0.02],
  ] as Array<[string, number, string, number]>
).map(([name, radius, color, z]) => ({
  name,
  color,
  geometry: arch(radius, 0.33, 0.95),
  position: [0, 0.02, z],
}))

export const studies: StudyDesign[] = [
  {
    name: 'Stones',
    title: 'Stones',
    subtitle: 'Orbit, as animated',
    background: '#e6bfa0',
    ink: '#4a1d12',
    roughness: 0.62,
    clearcoat: 0.12,
    pieces: stones,
  },
  {
    name: 'Arches',
    title: 'Arches',
    subtitle: 'Same Orbit, slower, with Drift on top',
    background: '#aebfe0',
    ink: '#14244f',
    roughness: 0.34,
    clearcoat: 0.5,
    pieces: arches,
  },
]

export type Piece = {
  name: string
  mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>
  /** Holds the piece where it belongs, so its own place starts at 0. */
  place: Group
}

/** A sculpture on an endless floor, and a camera that looks at it. */
export function createStudy(design: StudyDesign, environment: Texture) {
  const scene = new Scene()
  scene.background = new Color(design.background)
  scene.fog = new Fog(design.background, 16, 30)
  scene.environment = environment
  scene.environmentIntensity = 0.55

  const floor = new Mesh(
    new PlaneGeometry(120, 120),
    new MeshPhysicalMaterial({color: design.background, roughness: 0.95}),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true

  const pieces = design.pieces.map(({name, color, geometry, position}) => {
    const place = new Group()
    place.position.set(...position)
    const mesh = new Mesh(
      geometry,
      new MeshPhysicalMaterial({
        color,
        roughness: design.roughness,
        clearcoat: design.clearcoat,
        clearcoatRoughness: 0.25,
      }),
    )
    mesh.castShadow = mesh.receiveShadow = true
    place.add(mesh)
    scene.add(place)
    return {name, mesh, place} as Piece
  })

  const key = new DirectionalLight('#fff1e0', 2.6)
  key.position.set(-5, 8, 5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 7
  key.shadow.normalBias = 0.03
  Object.assign(key.shadow.camera, {
    left: -5,
    right: 5,
    top: 6,
    bottom: -3,
    near: 1,
    far: 24,
  })

  const camera = new PerspectiveCamera(30, 1, 0.1, 60)
  scene.add(floor, key)
  return {scene, camera, pieces, key, floor}
}

const degrees = Math.PI / 180

/** Puts the camera on a sphere around the middle of the sculpture. */
export function orbitCamera(
  camera: PerspectiveCamera,
  v: {angle: number; height: number; distance: number; roll: number},
  targetY: number,
) {
  const [angle, height] = [v.angle * degrees, v.height * degrees]
  camera.position.set(
    Math.sin(angle) * Math.cos(height) * v.distance,
    targetY + Math.sin(height) * v.distance,
    Math.cos(angle) * Math.cos(height) * v.distance,
  )
  camera.lookAt(0, targetY, 0)
  camera.rotateZ(v.roll * degrees)
}
