import {types} from '@unseenco/backstage'
import {colour, num} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'
import {addLook, numbers} from './props'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CubeCamera,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  HalfFloatType,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
  WebGLCubeRenderTarget,
} from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Chrome, glass and paint on coloured paper. A few shapes to try the gizmo on. */
const sweep = {wall: -4.5, curve: 3.5, height: 16}

export function createStillLife(sheet, environment) {
  const scene = new Scene()
  scene.name = 'Still life'
  scene.environment = environment
  scene.background = new Color(0x2440d6)

  const camera = new PerspectiveCamera(24, 1, 0.1, 200)
  camera.name = 'Camera'
  camera.position.set(1.2, 3.1, 19)
  camera.lookAt(0, 1.55, 0)

  const sun = new DirectionalLight(0xfff1e2, 2.6)
  sun.position.set(-5, 8, 9)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 7
  sun.shadow.blurSamples = 20
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, {left: -8, right: 8, top: 8, bottom: -4})
  scene.add(sun)

  const paint = (name, color, rest = {}) =>
    new MeshStandardMaterial({name, color, roughness: 0.7, ...rest})
  const chrome = new MeshPhysicalMaterial({
    name: 'Chrome',
    color: 0xffffff,
    metalness: 1,
    roughness: 0.03,
  })
  const glass = new MeshPhysicalMaterial({
    name: 'Glass',
    color: 0xffffff,
    roughness: 0.02,
    transmission: 1,
    thickness: 1.4,
    ior: 1.48,
    dispersion: 4,
    attenuationColor: new Color(0xbfe6ff),
    attenuationDistance: 6,
  })

  const paper = new Mesh(
    createSweep(sweep),
    paint('Paper', 0x2440d6, {roughness: 0.95}),
  )
  const shapes = [
    [
      'Block',
      new RoundedBoxGeometry(2.1, 1.1, 2.1, 6, 0.05),
      paint('Bone', 0xf1e6d6),
      [-1.55, 0.55, -0.4],
      [0, 0.42, 0],
    ],
    [
      'Chrome ball',
      new SphereGeometry(1.02, 96, 64),
      chrome,
      [-1.6, 2.12, -0.4],
      [0, 0, 0],
    ],
    [
      'Column',
      new CylinderGeometry(0.62, 0.62, 3.6, 96),
      paint('Ink', 0x14161c, {roughness: 0.35}),
      [0.75, 1.8, -1.5],
      [0, 0, 0],
    ],
    [
      'Glass bar',
      new CapsuleGeometry(0.52, 2.3, 24, 64),
      glass,
      [1.6, 1.67, 0.7],
      [0, 0, 0],
    ],
    [
      'Hoop',
      new TorusGeometry(1.22, 0.2, 48, 160),
      paint('Vermilion', 0xff3d14, {roughness: 0.42}),
      [3.05, 1.42, -0.7],
      [0, -0.5, 0],
    ],
    [
      'Small ball',
      new SphereGeometry(0.36, 64, 48),
      paint('Yolk', 0xffb91f, {roughness: 0.3}),
      [0.25, 0.36, 1.5],
      [0, 0, 0],
    ],
    [
      'Plate',
      new BoxGeometry(0.07, 2.9, 2),
      chrome,
      [-3.2, 1.45, -1.2],
      [0, 0.62, 0],
    ],
  ]

  autoAddCamera(camera, sheet, {scene})
  paper.name = 'Paper'
  paper.receiveShadow = true
  scene.add(paper)
  for (const [name, geometry, material, position, rotation] of shapes) {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(...position)
    mesh.rotation.set(...rotation)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    autoAddObject(mesh, sheet)
  }

  // These two are animated. The sheet's props are out of an AI agent's reach, so
  // `Environment` and `Sun` have a gain each that multiplies them.
  let animated = {softboxes: 1.3, sun: 2.6}
  const gains = {softboxes: 1, sun: 1}
  const lightUp = () => {
    scene.environmentIntensity = animated.softboxes * gains.softboxes
    sun.intensity = animated.sun * gains.sun
  }
  sheet
    .props({
      softboxes: types.number(1.3, {range: [0, 3], nudgeMultiplier: 0.01}),
      sun: types.number(2.6, {range: [0, 10], nudgeMultiplier: 0.1}),
    })
    .onValuesChange((v) => {
      animated = v
      lightUp()
    })

  // Everything else a photographer would move: the sun, the paper, the shapes.
  sheet
    .object('Sun', {
      color: colour('#fff1e2'),
      power: num(1, 0, 4, 'power ×'),
      x: num(-5, -20, 20),
      y: num(8, 1, 25),
      z: num(9, -20, 20),
      softness: num(7, 0, 25, 'shadow softness'),
      shadow: num(1, 0, 1, 'shadow darkness'),
    })
    .onValuesChange((v) => {
      applyColor(sun.color, v.color)
      gains.sun = v.power
      lightUp()
      sun.position.set(v.x, v.y, v.z)
      sun.shadow.radius = v.softness
      sun.shadow.intensity = v.shadow
    })
  sheet
    .object('Environment', {
      intensity: num(1, 0, 4, 'intensity ×'),
      turn: num(0, -180, 180),
    })
    .onValuesChange((v) => {
      gains.softboxes = v.intensity
      lightUp()
      scene.environmentRotation.y = (v.turn * Math.PI) / 180
    })

  let swept = JSON.stringify(sweep)
  sheet
    // One colour for the paper and everything past its edges.
    .object('Paper', {
      color: types.rgba({r: 0.14, g: 0.25, b: 0.84, a: 1}),
      roughness: num(0.95, 0, 1),
      metalness: num(0, 0, 1),
      clearcoat: num(0, 0, 1),
      wall: num(sweep.wall, -14, -1.5, 'wall distance'),
      curve: num(sweep.curve, 0.3, 9, 'curve radius'),
      height: num(sweep.height, 4, 30, 'wall height'),
    })
    .onValuesChange((v) => {
      const {r, g, b} = v.color
      paper.material.color.setRGB(r, g, b, SRGBColorSpace)
      scene.background.setRGB(r, g, b, SRGBColorSpace)
      paper.material.roughness = v.roughness
      paper.material.metalness = v.metalness
      paper.material.clearcoat = v.clearcoat
      const shape = {wall: v.wall, curve: v.curve, height: v.height}
      if (JSON.stringify(shape) === swept) return
      swept = JSON.stringify(shape)
      paper.geometry.dispose()
      paper.geometry = createSweep(shape)
    })

  // Shapes that can be changed without being scaled. Rebuilt only when a value
  // is not the one the shape was made with.
  const shape = (name, label, rows, build) => {
    const mesh = scene.getObjectByName(name)
    let built = JSON.stringify(Object.fromEntries(rows))
    sheet.object(label, numbers(rows)).onValuesChange((v) => {
      const key = JSON.stringify(v)
      if (key === built) return
      built = key
      mesh.geometry.dispose()
      mesh.geometry = build(v)
    })
  }
  shape(
    'Block',
    'Block / Shape',
    [['corner', 0.05, 0, 0.54, 'corner radius']],
    (v) => new RoundedBoxGeometry(2.1, 1.1, 2.1, 6, v.corner),
  )
  shape(
    'Hoop',
    'Hoop / Shape',
    [['tube', 0.2, 0.03, 0.6, 'tube thickness']],
    (v) => new TorusGeometry(1.22, v.tube, 48, 160),
  )
  shape('Column', 'Column / Shape', [['sides', 96, 3, 96]], (v) => {
    const sides = Math.round(v.sides)
    const geometry = new CylinderGeometry(0.62, 0.62, 3.6, sides)
    return sides < 24 ? toCreasedNormals(geometry, Math.PI / 5) : geometry
  })
  createScatter(sheet, scene)
  const look = addLook(sheet)

  // The chrome reflects the other shapes as well as the softboxes. Everything
  // here can move, so what it sees is drawn again every frame.
  const ball = scene.getObjectByName('Chrome ball')
  const mirror = new CubeCamera(
    0.1,
    100,
    new WebGLCubeRenderTarget(512, {type: HalfFloatType}),
  )
  chrome.envMap = mirror.renderTarget.texture

  return {
    scene,
    camera,
    look,
    isDaylight: true,
    onFrame(_elapsed, renderer) {
      const {background} = scene
      const {visible} = ball
      scene.background = environment
      ball.visible = paper.visible = false
      renderer.shadowMap.autoUpdate = false
      mirror.position.copy(ball.position)
      mirror.update(renderer, scene)
      renderer.shadowMap.autoUpdate = true
      ball.visible = visible
      paper.visible = true
      scene.background = background
    },
  }
}

/** Photographer's paper: a floor that curves up into a wall, with no corner. */
function createSweep({wall: back, curve: bend, height}) {
  const front = 14
  const profile = new Shape()
  profile.moveTo(front, 0)
  profile.lineTo(back + bend, 0)
  profile.absarc(back + bend, bend, bend, -Math.PI / 2, -Math.PI, true)
  profile.lineTo(back, height)
  profile.lineTo(back - 0.1, height)
  profile.lineTo(back - 0.1, -0.1)
  profile.lineTo(front, -0.1)
  const geometry = new ExtrudeGeometry(profile, {
    depth: 80,
    bevelEnabled: false,
    curveSegments: 64,
  })
    .translate(0, 0, -40)
    .rotateY(-Math.PI / 2)
  return toCreasedNormals(geometry, Math.PI / 5)
}

/** Small things to scatter over the paper. None until `count` is raised. */
function createScatter(sheet, scene) {
  const most = 80
  const geometries = {
    sphere: new SphereGeometry(1, 32, 24),
    cube: new BoxGeometry(1.4, 1.4, 1.4),
    ring: new TorusGeometry(0.8, 0.28, 16, 48),
    cone: new ConeGeometry(0.8, 1.6, 32),
  }
  // How far up from the paper each one's middle sits, in sizes.
  const lift = {sphere: 1, cube: 0.7, ring: 1.08, cone: 0.8}
  const material = new MeshStandardMaterial({color: 0xffb91f, roughness: 0.4})
  const mesh = new InstancedMesh(geometries.sphere, material, most)
  mesh.name = 'Scatter'
  mesh.count = 0
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)

  const dummy = new Object3D()
  const tint = new Color()
  const white = new Color(1, 1, 1)
  const random = (i, salt, seed) => {
    const value = Math.sin(i * 127.1 + salt * 311.7 + seed * 74.7) * 43758.5453
    return value - Math.floor(value)
  }
  sheet
    .object('Scatter', {
      ...numbers([
        ['count', 0, 0, most],
        ['size', 0.35, 0.1, 1.5],
        ['spread', 6, 1, 14],
        ['varied', 0.5, 0, 1, 'size variety'],
      ]),
      shape: types.stringLiteral('sphere', {
        sphere: 'Sphere',
        cube: 'Cube',
        ring: 'Ring',
        cone: 'Cone',
      }),
      color: colour('#ffb91f'),
      colourVariety: num(0.3, 0, 1, 'colour variety'),
      roughness: num(0.4, 0, 1),
      metalness: num(0, 0, 1),
      seed: num(1, 1, 99, 'arrangement'),
    })
    .onValuesChange((v) => {
      applyColor(material.color, v.color)
      material.roughness = v.roughness
      material.metalness = v.metalness
      mesh.geometry = geometries[v.shape]
      const count = Math.round(v.count)
      mesh.count = count
      for (let i = 0; i < count; i++) {
        const size = v.size * (1 - v.varied * 0.7 * random(i, 3, v.seed))
        dummy.position.set(
          (random(i, 1, v.seed) - 0.5) * 2 * v.spread,
          size * lift[v.shape],
          (random(i, 2, v.seed) - 0.5) * v.spread * 1.4 + 1,
        )
        dummy.rotation.set(0, random(i, 4, v.seed) * 6, 0)
        dummy.scale.setScalar(size)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        // Each takes a share of a random hue, so they are not a row of one thing.
        tint
          .setHSL(random(i, 5, v.seed), 1, 0.5)
          .lerp(white, 1 - v.colourVariety)
        mesh.setColorAt(i, tint)
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
}
