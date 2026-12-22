import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
} from '@unseenco/backstage/core-lite'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio-lite'
import {
  autoAddCamera,
  autoAddObject,
} from '@unseenco/backstage/threejs?backstage-lite-peers'
import {buildExtension} from '@unseenco/backstage/threejs/extension?backstage-lite-peers'
import {
  Color,
  Group,
  HalfFloatType,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {createGem} from './gem'
import state from './state.json'

/**
 * The Three.js extension on Backstage Lite: static props, no sequencer. The
 * stones turn in code; their cut, colour and light are what Studio edits.
 */

const rafDriver = createRafDriver({name: 'lite-with-threejs'})
setCoreRafDriver(rafDriver)

studio.initialize({
  ...demoStudio('Lite with Three.js', httpVersionsProvider),
  rafDriver,
})

const project = getProject('Lite with Three.js', {state})
const sheet = project.sheet('Stones')

const canvas = document.getElementById('canvas') as HTMLCanvasElement

const shell = mountDemoShell({
  studio,
  canvas,
  sequencer: false,
  title: 'Lite with Three.js',
  description:
    'The same devtools as full Studio, in the Lite build. Select a stone and change its <strong>uIor</strong> or <strong>uDispersion</strong>.',
  breakout: 0.5,
})

const renderer = new WebGLRenderer({
  canvas,
  powerPreference: 'high-performance',
})
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = NeutralToneMapping

const scene = new Scene()
scene.name = 'Stones'
scene.background = new Color(0x050506)

const camera = new PerspectiveCamera(26, 1, 0.1, 100)
camera.position.set(0, 1.3, 9)
camera.lookAt(0, 0, 0)

const stones = [
  createGem('White', '#ffffff'),
  createGem('Rose', '#ff8f86'),
  createGem('Blue', '#7fb4ff'),
]
autoAddCamera(camera, sheet, {scene})
const turntables = stones.map((stone) => {
  // The turn goes on a parent, so it never fights the rotation set in Studio.
  const turntable = new Group()
  turntable.add(stone)
  scene.add(turntable)
  autoAddObject(stone, sheet)
  return turntable
})

const devtools = buildExtension({
  renderer,
  scenes: [{scene, camera}],
  studio,
})

studio.extend(devtools.extension)

const composer = new EffectComposer(
  renderer,
  new WebGLRenderTarget(1, 1, {type: HalfFloatType, samples: 4}),
)
const pass = new RenderPass(scene, camera)
composer.addPass(pass)
composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.12, 0.35, 1.5))
composer.addPass(new OutputPass())

bindDockedThreeViewport({
  studio,
  canvas,
  renderer: {
    setSize(width, height) {
      renderer.setSize(width, height, false)
      composer.setPixelRatio(renderer.getPixelRatio())
      composer.setSize(width, height)
    },
  },
  cameras: camera,
})

const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches

function loop(time: number) {
  requestAnimationFrame(loop)
  rafDriver.tick(time)
  turntables.forEach((turntable, i) => {
    turntable.rotation.y = isStill ? 0 : Math.sin(time * 0.00022 + i * 2) * 0.5
    // About the stone's own middle, wherever Studio has put it.
    const {position} = stones[i]
    turntable.position
      .copy(position)
      .applyEuler(turntable.rotation)
      .negate()
      .add(position)
  })
  devtools.update()
  frameFreeArea(shell, camera, canvas, 1.95)
  pass.camera = devtools.getCamera() as PerspectiveCamera
  composer.render()
}

void project.ready.then(() => {
  requestAnimationFrame(loop)
})
