import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import {createGlazeTexture, createVase} from './vase'

const night = 0x1a0d18

/** A vase in front of a ring light. Everything here is named, for the outline. */
export function createScene(environment) {
  const scene = new Scene()
  scene.name = 'Room'
  scene.background = new Color(night)
  scene.fog = new Fog(night, 14, 34)
  scene.environment = environment
  scene.environmentIntensity = 0.55

  const vase = createVase(
    new MeshPhysicalMaterial({
      name: 'Glaze',
      map: createGlazeTexture(),
      roughness: 0.42,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  )

  // One material on four meshes. With `materials: 'separate'` it has an object
  // of its own from the start, and each mesh shows its props.
  const stone = new MeshStandardMaterial({
    name: 'Stone',
    color: 0x6b3450,
    roughness: 0.62,
  })
  const mesh = (name, geometry, material, [x, y, z]) => {
    const result = new Mesh(geometry, material)
    result.name = name
    result.position.set(x, y, z)
    result.castShadow = result.receiveShadow = true
    return result
  }
  const set = new Group()
  set.name = 'Set'
  set.add(
    mesh(
      'Plinth',
      new CylinderGeometry(1.5, 1.5, 0.5, 128),
      stone,
      [0, -0.25, 0],
    ),
    mesh(
      'Step',
      new CylinderGeometry(2.6, 2.6, 0.35, 128),
      stone,
      [0, -0.675, 0],
    ),
    mesh(
      'Pebble',
      new SphereGeometry(0.42, 64, 48),
      stone,
      [1.95, -0.08, 0.95],
    ),
    mesh('Seed', new SphereGeometry(0.2, 48, 32), stone, [-1.9, -0.3, 1.2]),
  )
  const floor = mesh(
    'Floor',
    new PlaneGeometry(80, 80),
    new MeshStandardMaterial({name: 'Floor', color: 0x3a1c30, roughness: 0.5}),
    [0, -0.85, 0],
  )
  floor.rotation.x = -Math.PI / 2
  floor.castShadow = false
  set.add(floor)

  // Brighter than white, so it blooms. Backstage shows the colour and how far
  // above 1 it goes as two props.
  const halo = mesh(
    'Halo',
    new TorusGeometry(2.35, 0.045, 32, 256),
    new MeshBasicMaterial({name: 'Halo', color: new Color(7, 2.1, 0.75)}),
    [0, 1.75, -1.7],
  )
  halo.castShadow = halo.receiveShadow = false

  const key = new DirectionalLight(0xffe2c8, 2.4)
  key.name = 'Key'
  key.position.set(-5, 7, 6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 6
  key.shadow.normalBias = 0.02
  key.shadow.bias = -0.0003
  Object.assign(key.shadow.camera, {
    left: -4.5,
    right: 4.5,
    top: 4.5,
    bottom: -4.5,
    near: 1,
    far: 20,
  })
  const spill = new PointLight(0xff7a3c, 26, 0, 1.9)
  spill.name = 'Halo spill'
  spill.position.set(0, 1.75, -1.5)
  const sky = new HemisphereLight(0xb58ac9, 0x2a0f1c, 0.7)
  sky.name = 'Sky'
  const lights = new Group()
  lights.name = 'Lights'
  lights.add(key, spill, sky)

  const camera = (name, fov, position, lookAt) => {
    const result = new PerspectiveCamera(fov, 1, 0.1, 100)
    result.name = name
    result.position.set(...position)
    result.lookAt(...lookAt)
    return result
  }
  const cameras = [
    camera('Wide', 26, [0, 2.1, 13.5], [0, 1.35, 0]),
    camera('Close-up', 24, [-4.6, 3.2, 6.6], [0, 1.75, 0]),
    camera('Low', 34, [3.4, -0.35, 7.2], [0, 1.55, -0.4]),
  ]
  const rig = new Group()
  rig.name = 'Cameras'
  rig.add(...cameras)

  scene.add(vase, set, halo, lights, rig)
  return {scene, cameras}
}
