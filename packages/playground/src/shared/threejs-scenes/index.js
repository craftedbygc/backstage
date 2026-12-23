import {
  HalfFloatType,
  NeutralToneMapping,
  Timer,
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
import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
} from '@unseenco/backstage'
import {configureBackstageThreejs} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createMonolith} from './monolith'
import {createPlanet} from './planet'
import {addGrade} from '../../kit/props'
import {applyLook} from './props'
import {createStillLife} from './stillLife'
import state from './state.json'

/**
 * The Three.js extension: switch between scenes, orbit the camera, click objects
 * in the viewport to select them and move them with the transform gizmo.
 */
const rafDriver = createRafDriver({name: 'threejs-scenes'})
setCoreRafDriver(rafDriver)

studio.initialize({
  ...demoStudio('Three.js scenes', httpVersionsProvider),
  rafDriver,
})

const extraUniforms = [
  // Monolith: the sky, the water and the glow round the seam.
  'uGlowPower',
  'uGlowDir',
  'uStarCut',
  'uStarSize',
  'uStarGrid',
  'uTwinkle',
  'uCloudScale',
  'uCloudSpeed',
  'uCloudLow',
  'uRise',
  'uRippleScale',
  'uRippleSpeed',
  'uSaltScale',
  'uMirror',
  'uBlur',
  'uCrust',
  'uWide',
  'uHalo',
  'uCore',
  // Planet: its weather, its glow, its rings and the sun's colour.
  'uTurn',
  'uDrift',
  'uStormScale',
  'uDetail',
  'uPolar',
  'uRimColor',
  'uRimGlow',
  'uEdgeColor',
  'uEdgeGlow',
  'uNightReach',
  'uInner',
  'uOuter',
  'uGapAt',
  'uGapWidth',
  'uNightLit',
  'uReach',
  'uSharp',
  'uTint',
]

configureBackstageThreejs({
  autoAddObject: {
    exclude: {
      // Set by the render loop or by the sheet's props, so not editable.
      uniforms: [
        'uTime',
        'uSun',
        'uPower',
        'uHaze',
        'uGlow',
        'uFog',
        'color',
        'tDiffuse',
        'textureMatrix',
        // Props of their own, by plain names.
        ...extraUniforms,
      ],
    },
  },
})

const canvas = document.getElementById('canvas')

const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Three.js scenes',
  description:
    'Switch scenes from the toolbar. Turn on <strong>orbit mode</strong> next to it to click objects and move them with the gizmo.',
  breakout: 0.3,
})

async function main() {
  const project = getProject('Three.js scenes', {state})
  await project.ready

  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap

  const night = createSoftboxEnvironment(renderer, {
    room: '#05090b',
    panels: [
      {position: [-9, 3, 2], size: [1, 12], power: 5, color: '#a9d3de'},
      {position: [9, 5, -3], size: [3, 9], power: 1.6, color: '#5f97a6'},
      {position: [0, 9, 4], size: [12, 1], power: 1.5, color: '#cfe6ee'},
    ],
  })
  const daylight = createSoftboxEnvironment(renderer, {
    room: '#1b2f8f',
    panels: [
      {position: [-8, 5, 5], size: [5, 9], power: 3.2},
      {position: [8, 3, 4], size: [1.4, 11], power: 4},
      {position: [0, 10, 0], size: [9, 4], power: 2.4},
      // Black cards give chrome and glass their dark edges.
      {position: [2, 1, 11], size: [4, 14], power: 0.02},
      {position: [-10, 2, -3], size: [2, 14], power: 0.02},
    ],
  })

  const sheets = ['Planet', 'Monolith', 'Still life'].map((name) =>
    project.sheet(name),
  )
  const scenes = [
    createPlanet(sheets[0]),
    await createMonolith(sheets[1], night),
    createStillLife(sheets[2], daylight),
  ]

  // Each scene has its own grade. Its layers sit on the page, so only the
  // scene on show may have them.
  const grades = sheets.map((sheet) => {
    const before = shell.root.children.length
    addGrade(shell, sheet)
    return [...shell.root.children].slice(before)
  })

  // Every scene has a sequence, and one Play button that belongs to it.
  const players = []
  for (const sheet of sheets) {
    players.push(await addPlayback(shell, sheet, {autoplay: false}))
  }
  const buttons = shell.root.querySelectorAll('.pg-btn[data-primary]')
  let active = scenes[0]
  const show = (scene) => {
    active = scenes.find((candidate) => candidate.scene === scene)
    scenes.forEach((candidate, i) => {
      const isActive = candidate === active
      buttons[i].style.display = isActive ? '' : 'none'
      for (const layer of grades[i]) {
        layer.style.visibility = isActive ? '' : 'hidden'
      }
      if (isActive && !prefersReducedMotion) players[i].play()
      else sheets[i].sequence.pause()
    })
  }

  const devtools = buildExtension({
    renderer,
    scenes: scenes.map(({scene, camera}) => ({scene, camera})),
    studio,
    // Draw calls, triangles and memory, in the scene inspector.
    stats: true,
    onSceneSwitch: (_name, scene) => show(scene),
  })
  studio.extend(devtools.extension)

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {type: HalfFloatType, samples: 4}),
  )
  const pass = new RenderPass(active.scene, active.camera)
  composer.addPass(pass)
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.24, 0.45, 1.1)
  composer.addPass(bloom)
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
    cameras: scenes.map(({camera}) => camera),
  })

  const timer = new Timer()
  requestAnimationFrame(function render(time) {
    requestAnimationFrame(render)
    rafDriver.tick(time)
    timer.update(time)
    active.onFrame?.(timer.getElapsed(), renderer)
    devtools.update()
    if (studio.ui.isPageCovered) return // the device preview draws it
    frameFreeArea(shell, active.camera, canvas, 1.7)
    pass.scene = active.scene
    bloom.enabled = !active.isDaylight
    pass.camera = active.camera
    applyLook(active.look, renderer, bloom)
    // In orbit mode the scene's camera stands in for the orbit camera while
    // this runs, so no pass needs to know about it.
    devtools.render(() => composer.render())
  })
  show(active.scene)
}

main().catch(console.error)
