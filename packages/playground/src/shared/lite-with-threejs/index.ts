import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
  types,
} from '@unseenco/backstage/core-lite'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio-lite'
import {
  autoAddCamera,
  autoAddObject,
  configureBackstageThreejs,
} from '@unseenco/backstage/threejs?backstage-lite-peers'
import {buildExtension} from '@unseenco/backstage/threejs/extension?backstage-lite-peers'
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  CineonToneMapping,
  Color,
  Group,
  HalfFloatType,
  LinearToneMapping,
  NeutralToneMapping,
  NoToneMapping,
  PerspectiveCamera,
  ReinhardToneMapping,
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
import {addGrade, applyText, colour, num, textProps} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'
import {classicCut, createGem, recut, room} from './gem'
import state from './state.json'

const tones = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  filmic: CineonToneMapping,
  reinhard: ReinhardToneMapping,
  linear: LinearToneMapping,
  none: NoToneMapping,
}

const copyCss = `
.copy {
  position: absolute;
  left: 5cqw;
  bottom: 9cqh;
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  max-width: 55cqw;
  color: #f4f4f6;
  pointer-events: none;
}
.copy h2 { margin: 0; font-size: calc(clamp(24px, 5cqw, 72px) * var(--size, 1)); }
.copy p { margin: 0; font-size: calc(clamp(12px, 1.4cqw, 18px) * var(--size, 1)); text-wrap: pretty; }
`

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

// Uniforms every stone shares are set by the props below, by plain names.
configureBackstageThreejs({
  autoAddObject: {
    exclude: {
      uniforms: [
        'facets',
        'uRoomTint',
        'uBoxes',
        'uSparkle',
        'uBase',
        'uAmbient',
        'uSoftness',
        'uBoxSize',
      ],
    },
  },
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
  markup: '<div class="copy"><h2></h2><p></p></div>',
  css: copyCss,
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
const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.12, 0.35, 1.5)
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
  cameras: camera,
})

const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches

// The stones, from the cut to the room they sit in.
const radians = Math.PI / 180
sheet
  .object('Cut', {
    crown: num(classicCut.crown, 25, 45, 'crown angle °'),
    pavilion: num(classicCut.pavilion, 38, 44, 'pavilion angle °'),
    star: num(classicCut.star, 12, 32, 'star facets °'),
    table: num(classicCut.table, 0.25, 0.5, 'table height'),
    girdle: num(classicCut.girdle, 0, 0.1, 'girdle thickness'),
  })
  .onValuesChange(recut)
sheet
  .object('Light', {
    color: colour('#ffffff'),
    key: num(2.6, 0, 10),
    strip: num(3.4, 0, 10),
    top: num(2.2, 0, 10),
    back: num(1.8, 0, 10),
    floor: num(1.5, 0, 10),
    sparkle: num(5, 0, 20),
    softness: num(0.12, 0.01, 1, 'edge softness'),
    size: num(1, 0.3, 3, 'box size ×'),
    ambient: num(0.05, 0, 1),
    base: num(0.008, 0, 0.3, 'room glow'),
  })
  .onValuesChange((v) => {
    applyColor(room.uRoomTint.value, v.color)
    room.uBoxes.value = [v.key, v.strip, v.top, v.back, v.floor]
    room.uSparkle.value = v.sparkle
    room.uSoftness.value = v.softness
    room.uBoxSize.value = v.size
    room.uAmbient.value = v.ambient
    room.uBase.value = v.base
  })
sheet.object('Background', {color: colour('#050506')}).onValuesChange((v) => {
  applyColor(scene.background as Color, v.color)
})
sheet
  .object('Look', {
    exposure: num(1, 0, 4),
    tone: types.stringLiteral('neutral', {
      neutral: 'Neutral',
      aces: 'ACES',
      agx: 'AgX',
      filmic: 'Filmic',
      reinhard: 'Reinhard',
      linear: 'Linear',
      none: 'None',
    }),
    bloom: num(0.12, 0, 3),
    bloomRadius: num(0.35, 0, 1),
    bloomThreshold: num(1.5, 0, 3),
  })
  .onValuesChange((v) => {
    renderer.toneMappingExposure = v.exposure
    renderer.toneMapping = tones[v.tone]
    bloom.strength = v.bloom
    bloom.radius = v.bloomRadius
    bloom.threshold = v.bloomThreshold
  })
const sway = sheet.object('Stones / Motion', {
  sway: num(0.5 / radians, 0, 180, 'sway °'),
  speed: num(1, 0, 6, 'speed ×'),
})

// Copy the page can have: empty until someone writes it.
for (const [name, selector, design] of [
  [
    'Headline',
    '.copy h2',
    {text: '', color: '#f4f4f6', weight: 600, tracking: -0.03, leading: 1.05},
  ],
  [
    'Subline',
    '.copy p',
    {text: '', color: '#a6a8b2', weight: 400, leading: 1.4},
  ],
] as const) {
  const element = shell.stage.querySelector<HTMLElement>(selector)!
  sheet
    .object(`Page / ${name}`, textProps(design))
    .onValuesChange((v) => applyText(element, v))
}
addGrade(shell, sheet)

function loop(time: number) {
  requestAnimationFrame(loop)
  rafDriver.tick(time)
  turntables.forEach((turntable, i) => {
    const motion = sway.value
    turntable.rotation.y = isStill
      ? 0
      : Math.sin(time * 0.00022 * motion.speed + i * 2) * motion.sway * radians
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
