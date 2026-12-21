import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
} from '@unseenco/backstage/core-lite'
import studio from '@unseenco/backstage/studio-lite'
import {
  autoAddCamera,
  autoAddObject,
} from '@unseenco/backstage/threejs?backstage-lite-peers'
import {buildExtension} from '@unseenco/backstage/threejs/extension?backstage-lite-peers'
import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {mountDemoShell} from '../../kit/demoShell'
import state from './state.json'

/** The Three.js extension on Backstage Lite: static props, no sequencer. */

const rafDriver = createRafDriver({name: 'backstage-lite-three'})
setCoreRafDriver(rafDriver)

studio.initialize({
  // Lite closes the sequencer for good, which full Studio would pick up on this
  // origin's other pages if they shared storage.
  persistenceKey: 'playground-lite',
  rafDriver,
})

const project = getProject('Lite Three.js demo', {state})
const sheet = project.sheet('Gem')

const canvas = document.getElementById('canvas') as HTMLCanvasElement

mountDemoShell({
  studio,
  canvas,
  sequencer: false,
  title: 'Lite with Three.js',
  description:
    'The same devtools as full Studio, in the Lite build. Everything here is a static value.',
})

const renderer = new WebGLRenderer({antialias: true, canvas})
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))

const scene = new Scene()
scene.name = 'Gem'
scene.background = new Color(0x0b0b10)

const camera = new PerspectiveCamera(38, 1, 0.1, 100)
camera.position.set(0, 1.4, 11)
camera.lookAt(0, 0, 0)

const key = new DirectionalLight(0xfff0dc, 3.2)
key.position.set(4, 7, 5)
const rim = new DirectionalLight(0x7cb7e8, 2.4)
rim.position.set(-6, 2, -3)
scene.add(key, rim, new HemisphereLight(0x9aa8e0, 0x3a2430, 1))

const gem = new Mesh(
  new IcosahedronGeometry(1.7),
  new MeshStandardMaterial({color: 0xe88470, flatShading: true}),
)
gem.name = 'Gem'
gem.position.y = 0.4
const plinth = new Mesh(
  new CylinderGeometry(2.4, 2.6, 0.5, 64),
  new MeshStandardMaterial({color: 0x26346b, roughness: 0.6}),
)
plinth.name = 'Plinth'
plinth.position.y = -2
scene.add(gem, plinth)

autoAddCamera(camera, sheet, {scene})
autoAddObject(gem, sheet)
autoAddObject(plinth, sheet)

const devtools = buildExtension({
  renderer,
  scenes: [{scene, camera}],
  studio,
})

studio.extend(devtools.extension)

bindDockedThreeViewport({studio, canvas, renderer, cameras: camera})

function loop(time: number) {
  requestAnimationFrame(loop)
  rafDriver.tick(time)
  devtools.update()
  renderer.render(scene, devtools.getCamera())
}

void project.ready.then(() => {
  requestAnimationFrame(loop)
})
