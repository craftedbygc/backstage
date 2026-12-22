import {types} from '@unseenco/backstage'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CubeCamera,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  HalfFloatType,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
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
    createSweep(),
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

  // One colour for the paper and everything past its edges.
  sheet
    .props({
      paper: types.rgba({r: 0.14, g: 0.25, b: 0.84, a: 1}),
      softboxes: types.number(1.3, {range: [0, 3], nudgeMultiplier: 0.01}),
      sun: types.number(2.6, {range: [0, 10], nudgeMultiplier: 0.1}),
    })
    .onValuesChange(({paper: {r, g, b}, softboxes, sun: power}) => {
      paper.material.color.setRGB(r, g, b, SRGBColorSpace)
      scene.background.setRGB(r, g, b, SRGBColorSpace)
      scene.environmentIntensity = softboxes
      sun.intensity = power
    })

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
function createSweep() {
  const [front, back, height, bend] = [14, -4.5, 16, 3.5]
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
