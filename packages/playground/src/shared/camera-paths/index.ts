import {NeutralToneMapping, VSMShadowMap, WebGLRenderer} from 'three'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'
import {autoAddObjects, autoAddRenderer} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade} from '../../kit/props'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createScene} from './scene'
import state from './state.json'

/**
 * `types.path()`: the code has a first version of the path, and a clip on the
 * camera plays it. Nothing here moves the camera.
 */
studio.initialize(demoStudio('Camera paths', httpVersionsProvider))

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Camera paths',
  description:
    'Select <strong>Fly through</strong>, turn on orbit mode and drag the line or its points. Open the clip on <strong>Camera</strong> in the sequencer and drag a dot sideways to go faster or slower.',
  breakout: 0.3,
})

async function main() {
  const project = getProject('Camera paths', {state})
  await project.ready
  const sheet = project.sheet('Court')

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap

  const {scene, camera} = createScene(
    createSoftboxEnvironment(renderer, {
      room: '#c9a48e',
      panels: [
        {position: [-8, 5, 4], size: [3, 10], power: 5, color: '#ffe6c9'},
        {position: [9, 4, -2], size: [2, 10], power: 2.5, color: '#b9d6e8'},
        {position: [0, 10, 0], size: [10, 4], power: 2},
      ],
    }),
  )

  sheet.object('Fly through', {
    path: types.path({
      points: [
        [-1.6, 1.5, 25],
        [0, 1.7, 17],
        [0.3, 1.9, 9.5],
        [4.8, 2.4, 4],
        [5.2, 3, -2.8],
        [-1, 3.8, -6.2],
        [-5.8, 2.8, 0],
        [-2.4, 1.6, 6.6],
      ],
      look: [
        {to: 'ahead'},
        {after: 1, k: 0.2, to: 'ahead'},
        {after: 1, k: 0.95, to: [0, 1.98, 0]},
      ],
      easeOut: 0.3,
    }),
  })
  autoAddObjects(scene, sheet)
  autoAddObjects(camera, sheet, {includeRoot: true})
  autoAddRenderer(renderer, sheet)
  addGrade(shell, sheet)

  const resize = ({width, height}: {width: number; height: number}) => {
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const devtools = buildExtension({
    renderer,
    studio,
    scenes: [{scene, camera}],
    onViewportResize: resize,
  })
  studio.extend(devtools.extension)

  const fitWindow = () =>
    resize({width: canvas.clientWidth, height: canvas.clientHeight})
  addEventListener('resize', fitWindow)
  fitWindow()

  requestAnimationFrame(function render() {
    requestAnimationFrame(render)
    devtools.update()
    frameFreeArea(shell, camera, canvas, 1.5)
    devtools.render((view) => renderer.render(scene, view))
  })

  void addPlayback(shell, sheet, {loop: true, still: 5})
}

main().catch(console.error)
