import {types} from '@unseenco/backstage'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
} from 'three'

function createScene(name, background) {
  const scene = new Scene()
  scene.name = name
  scene.background = new Color(background)
  const key = new DirectionalLight(0xfff0dc, 3)
  key.position.set(4, 7, 6)
  scene.add(key, new HemisphereLight(0x9aa8e0, 0x3a2430, 1.1))
  return {scene, key}
}

function createCamera(x, y, z, lookAtY) {
  const camera = new PerspectiveCamera(38, 1, 0.1, 200)
  camera.name = 'Camera'
  camera.position.set(x, y, z)
  camera.lookAt(0, lookAtY, 0)
  return camera
}

/** A few shapes on a table, to try the gizmo on. */
export function createProps(sheet) {
  const {scene} = createScene('Prop table', 0x1d2140)
  const camera = createCamera(0, 3.4, 13, -0.9)

  const shapes = [
    ['Table', new CylinderGeometry(5, 5, 0.3, 64), 0x2c3260, 0, -0.15],
    ['Cone', new ConeGeometry(0.9, 2.2, 48), 0xf3cf63, -2.7, 1.1],
    ['Gem', new IcosahedronGeometry(1.1), 0xe88470, 0, 1.1],
    ['Hoop', new TorusGeometry(0.85, 0.28, 24, 64), 0x7cb7e8, 2.7, 1.15],
  ]
  autoAddCamera(camera, sheet, {scene})
  for (const [name, geometry, color, x, y] of shapes) {
    const mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({name, color, roughness: 0.5}),
    )
    mesh.name = name
    mesh.position.set(x, y, 0)
    scene.add(mesh)
    autoAddObject(mesh, sheet)
  }
  return {scene, camera}
}

/** One object, and a light driven by the sheet's own props. */
export function createMoon(sheet) {
  const {scene, key} = createScene('Moon', 0x08080c)
  const camera = createCamera(0, 0, 16, -2.1)

  const moon = new Mesh(
    new SphereGeometry(2.3, 96, 64),
    new MeshStandardMaterial({name: 'Moon', color: 0xf2e6d2, roughness: 1}),
  )
  moon.name = 'Moon'
  scene.add(moon)

  autoAddCamera(camera, sheet, {scene})
  autoAddObject(moon, sheet)

  sheet
    .props({
      phase: types.number(0.2, {range: [-1, 1], nudgeMultiplier: 0.01}),
      brightness: types.number(3, {range: [0, 8]}),
    })
    .onValuesChange(({phase, brightness}) => {
      key.position.set(
        Math.sin(phase * Math.PI) * 9,
        2,
        Math.cos(phase * Math.PI) * 9,
      )
      key.intensity = brightness
    })
  return {scene, camera}
}
