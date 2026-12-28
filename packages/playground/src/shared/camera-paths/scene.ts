import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import type {Texture, BufferGeometry} from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const stone = (color: number, roughness = 0.85) =>
  new MeshPhysicalMaterial({color, roughness})

/** A slab with a round-topped opening, standing on y = 0. */
function archGeometry(width: number, height: number, opening: number) {
  const shape = new Shape()
  shape.moveTo(-width / 2, 0)
  shape.lineTo(-opening / 2, 0)
  shape.lineTo(-opening / 2, height * 0.55)
  shape.absarc(0, height * 0.55, opening / 2, Math.PI, 0, true)
  shape.lineTo(opening / 2, 0)
  shape.lineTo(width / 2, 0)
  shape.lineTo(width / 2, height)
  shape.lineTo(-width / 2, height)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.7,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 3,
    curveSegments: 48,
  })
  return geometry.translate(0, 0, -0.35)
}

/** Arches in a row towards a round court, with a sculpture in its middle. */
export function createScene(environment: Texture) {
  const scene = new Scene()
  scene.background = new Color(0xf0cdb4)
  scene.fog = new Fog(0xf0cdb4, 22, 62)
  scene.environment = environment
  scene.environmentIntensity = 0.55

  const camera = new PerspectiveCamera(38, 1, 0.1, 200)
  camera.name = 'Camera'
  camera.position.set(-1.6, 1.5, 25)

  const add = (
    parent: Scene | Group,
    name: string,
    geometry: BufferGeometry,
    material: MeshPhysicalMaterial,
  ) => {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const ground = add(
    scene,
    'Ground',
    new PlaneGeometry(240, 240),
    stone(0xe2a583, 0.95),
  )
  ground.rotation.x = -Math.PI / 2
  ground.castShadow = false

  const clay = stone(0xd98a66)
  clay.name = 'Clay'
  const avenue = new Group()
  avenue.name = 'Avenue'
  scene.add(avenue)
  for (let i = 0; i < 3; i++) {
    const arch = add(avenue, `Arch ${i + 1}`, archGeometry(6.4, 5.6, 3.4), clay)
    arch.position.set(0, 0, 18 - i * 4)
  }

  // The court: open towards the arches
  const court = new Group()
  court.name = 'Court'
  scene.add(court)
  const count = 13
  const columns = Array.from({length: count}, (_, i) => {
    const angle = Math.PI * (0.16 + (1.68 * i) / (count - 1))
    return new CylinderGeometry(0.34, 0.4, 5.6, 48).translate(
      Math.sin(angle) * 8,
      2.8,
      Math.cos(angle) * 8,
    )
  })
  add(court, 'Columns', mergeGeometries(columns), clay)
  const beam = add(
    court,
    'Beam',
    new TorusGeometry(8, 0.42, 24, 160, Math.PI * 1.72),
    clay,
  )
  beam.rotation.set(-Math.PI / 2, 0, -Math.PI * 0.36)
  beam.position.y = 5.7

  const sculpture = new Group()
  sculpture.name = 'Sculpture'
  scene.add(sculpture)
  const plinth = add(
    sculpture,
    'Plinth',
    new CylinderGeometry(1.5, 1.6, 0.5, 96),
    stone(0xf4e4d6, 0.6),
  )
  plinth.position.y = 0.25
  const ring = add(
    sculpture,
    'Ring',
    new TorusGeometry(1.25, 0.26, 48, 160),
    new MeshPhysicalMaterial({color: 0x1f4d47, roughness: 0.22, clearcoat: 1}),
  )
  ring.position.y = 1.98
  ring.rotation.y = 0.5
  const pearl = add(
    sculpture,
    'Pearl',
    new SphereGeometry(0.62, 96, 64),
    new MeshPhysicalMaterial({
      color: 0xff6a3d,
      roughness: 0.28,
      clearcoat: 0.8,
    }),
  )
  pearl.position.y = 1.98

  const sun = new DirectionalLight(0xffe2c0, 3.4)
  sun.name = 'Sun'
  sun.position.set(-12, 13, 11)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 5
  sun.shadow.bias = -0.0004
  Object.assign(sun.shadow.camera, {
    left: -22,
    right: 22,
    top: 22,
    bottom: -22,
    far: 60,
  })
  const sky = new HemisphereLight(0xbcd4e6, 0xe0a07c, 0.7)
  sky.name = 'Sky light'
  scene.add(sun, sky)

  return {scene, camera}
}
