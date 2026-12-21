import {Timer, WebGLRenderer} from 'three'
import studio from '@unseenco/backstage/studio'
import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
} from '@unseenco/backstage'
import {configureBackstageThreejs} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {mountDemoShell} from '../../kit/demoShell'
import {createStage} from './stage'
import {createProps, createMoon} from './otherScenes'
import state from './state.json'

/**
 * The Three.js extension: switch between scenes, orbit the camera, click objects
 * in the viewport to select them and move them with the transform gizmo.
 */
const rafDriver = createRafDriver({name: 'three-vanilla-devtools'})
setCoreRafDriver(rafDriver)

studio.initialize({rafDriver})

configureBackstageThreejs({
  // Set by the render loop, so it shouldn't be editable.
  autoAddObject: {exclude: {uniforms: ['uTime']}},
})

const canvas = document.getElementById('canvas')

mountDemoShell({
  studio,
  canvas,
  title: 'Three.js scenes',
  description:
    'Switch scenes from the toolbar. Turn on <strong>orbit mode</strong> next to it to click objects and move them with the gizmo.',
})

async function main() {
  const project = getProject('Three.js devtools demo', {state})
  await project.ready

  const renderer = new WebGLRenderer({antialias: true, canvas})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))

  const stage = await createStage(project.sheet('Stage'))
  const scenes = [
    {scene: stage.scene, camera: stage.camera},
    createProps(project.sheet('Prop table')),
    createMoon(project.sheet('Moon')),
  ]

  let activeScene = scenes[0].scene
  const devtools = buildExtension({
    renderer,
    scenes,
    studio,
    onSceneSwitch(_name, scene) {
      activeScene = scene
    },
  })
  studio.extend(devtools.extension)

  bindDockedThreeViewport({
    studio,
    canvas,
    renderer,
    cameras: scenes.map(({camera}) => camera),
  })

  const timer = new Timer()
  requestAnimationFrame(function render(time) {
    requestAnimationFrame(render)
    rafDriver.tick(time)
    timer.update(time)
    stage.onFrame(timer.getElapsed())
    devtools.update()
    renderer.render(activeScene, devtools.getCamera())
  })
}

main().catch(console.error)
