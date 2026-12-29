import {
  HalfFloatType,
  NeutralToneMapping,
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
import {getProject} from '@unseenco/backstage'
import {
  autoAddCameraSwitcher,
  autoAddObject,
  autoAddObjects,
  autoAddRenderer,
  configureBackstageThreejs,
} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade, num} from '../../kit/props'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {createScene} from './scene'
import state from './state.json'

/**
 * A whole scene registered with `autoAddObjects()`. It covers the props that
 * need more than a number: morph targets, a texture's repeat and offset, a
 * colour above white, a material that several meshes share, an environment map
 * from an `.hdr` file, and a camera switcher that cuts on keyframes.
 */
studio.initialize(demoStudio('Materials and cameras', httpVersionsProvider))

configureBackstageThreejs({
  // Every named material gets an object of its own.
  materials: 'separate',
  autoAddObject: {textureTransforms: true},
})

const canvas = document.getElementById('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Materials and cameras',
  description: `Select <strong>Vase</strong> for its shapes and glaze. Keyframe <strong>Camera switcher</strong> to cut between the three cameras. Relight it all: drop <a href="${import.meta.env.BASE_URL}hdr/dusk.hdr" download>dusk.hdr</a> on the <strong>environment</strong> of <strong>Room</strong>.`,
  breakout: 0.3,
})

async function main() {
  const project = getProject('Materials and cameras', {
    state,
    // The scene is lit by an `.hdr` file: its `environment` prop, which
    // `autoAddObject()` adds. The files are in src/public/hdr.
    assets: {baseUrl: `${import.meta.env.BASE_URL}hdr`},
  })
  await project.ready
  const sheet = project.sheet('Scene')

  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap

  const {scene, cameras} = createScene()

  autoAddObject(scene, sheet)
  autoAddObjects(scene, sheet)
  autoAddRenderer(renderer, sheet)
  const switcher = autoAddCameraSwitcher(sheet, cameras)

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {type: HalfFloatType, samples: 4}),
  )
  const pass = new RenderPass(scene, switcher.getCamera())
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.5, 0.6, 1)
  composer.addPass(pass)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  sheet
    .object('Bloom', {
      strength: num(0.5, 0, 3),
      radius: num(0.6, 0, 1),
      threshold: num(1, 0, 3),
    })
    .onValuesChange((values) => Object.assign(bloom, values))
  addGrade(shell, sheet)

  const resize = ({width, height}) => {
    renderer.setSize(width, height, false)
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(width, height)
    for (const camera of cameras) {
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
  }

  const devtools = buildExtension({
    renderer,
    studio,
    // The camera menu gets `Timeline`, which follows the cuts, and each camera.
    scenes: [{scene, cameraSwitcher: switcher}],
    stats: true,
    snap: {translate: 0.25, rotate: 15, scale: 0.1},
    // Studio resized the canvas to its docked viewport.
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
    if (studio.ui.isPageCovered) return // the device preview draws it
    for (const camera of cameras) frameFreeArea(shell, camera, canvas, 1.5)
    // The composer renders whichever camera it is given, orbit mode included.
    devtools.render((camera) => {
      pass.camera = camera
      composer.render()
    })
  })

  void addPlayback(shell, sheet, {loop: true, still: 0})
}

main().catch(console.error)
