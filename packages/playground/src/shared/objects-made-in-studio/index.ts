import {
  HalfFloatType,
  Mesh,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  SphereGeometry,
  VSMShadowMap,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'
import {
  addObjectFactories,
  addObjectFactory,
  autoAddObjects,
  autoAddRenderer,
} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade, colour, num} from '../../kit/props'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createNeon, createScene} from './scene'
import state from './state.json'

/**
 * `sheet.factory()`: the code makes an empty room, and everything standing in it
 * was added in Studio. The neon tube shows how code uses objects it didn't make:
 * it goes through every Point there is.
 */
studio.initialize(demoStudio('Objects made in Studio', httpVersionsProvider))

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Objects made in Studio',
  description:
    'Click the plus beside <strong>Set</strong> in the outline and add a <strong>Point</strong>: the tube bends to go through it. Right-click an object to duplicate or delete it.',
  breakout: 0.3,
})

async function main() {
  const project = getProject('Objects made in Studio', {state})
  await project.ready
  const sheet = project.sheet('Set')

  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap

  const {scene, camera} = createScene(
    createSoftboxEnvironment(renderer, {
      room: '#0b2a22',
      panels: [
        {position: [-8, 5, 4], size: [2.4, 11], power: 5, color: '#fff3e0'},
        {position: [9, 3, 1], size: [1.2, 12], power: 3, color: '#8fe3c8'},
        {position: [0, 10, 2], size: [10, 2], power: 2},
      ],
    }),
  )

  // What Studio's New menu lists. Register factories in production too: the
  // saved objects are made with them.
  const {Point} = addObjectFactories(scene, sheet)
  addObjectFactory(
    scene,
    sheet,
    'Glass ball',
    () => {
      const ball = new Mesh(
        new SphereGeometry(0.5, 64, 48),
        new MeshPhysicalMaterial({
          color: 0xc4f5e6,
          roughness: 0.04,
          clearcoat: 1,
          transmission: 1,
          thickness: 0.5,
          ior: 1.33,
        }),
      )
      ball.castShadow = true
      return ball
    },
    {
      onRemove(ball) {
        ball.geometry.dispose()
        ball.material.dispose()
      },
    },
  )

  autoAddObjects(scene, sheet)
  autoAddRenderer(renderer, sheet)

  const neon = createNeon()
  scene.add(neon.group)
  sheet
    .object('Neon tube', {
      color: colour('#ff5a36'),
      power: num(4, 0, 20),
      thickness: num(0.05, 0.01, 0.4),
      tension: num(0.5, 0, 1.5, 'curviness'),
      closed: types.boolean(false),
    })
    .onValuesChange((v) => neon.set(v))

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {type: HalfFloatType, samples: 4}),
  )
  const pass = new RenderPass(scene, camera)
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.6, 1)
  composer.addPass(pass)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  sheet
    .object('Bloom', {
      strength: num(0.3, 0, 3),
      radius: num(0.6, 0, 1),
      threshold: num(1, 0, 3),
    })
    .onValuesChange((values) => Object.assign(bloom, values))
  addGrade(shell, sheet)

  const resize = ({width, height}: {width: number; height: number}) => {
    renderer.setSize(width, height, false)
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  const devtools = buildExtension({
    renderer,
    studio,
    scenes: [{scene, camera}],
    snap: {translate: 0.25, rotate: 15, scale: 0.1},
    onViewportResize: resize,
  })
  studio.extend(devtools.extension)

  const fitWindow = () =>
    resize({width: canvas.clientWidth, height: canvas.clientHeight})
  addEventListener('resize', fitWindow)
  fitWindow()

  requestAnimationFrame(function render() {
    requestAnimationFrame(render)
    // Every Point there is now, with its position at this time in the sequence.
    neon.follow(Point.objects.map((point) => point.value.transform.position))
    devtools.update()
    frameFreeArea(shell, camera, canvas, 1.5)
    devtools.render((view) => {
      pass.camera = view
      composer.render()
    })
  })

  void addPlayback(shell, sheet, {loop: true, still: 0})
}

main().catch(console.error)
