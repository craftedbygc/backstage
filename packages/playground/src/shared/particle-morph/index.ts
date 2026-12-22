import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createProgram, fitCanvas, getGl, loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {
  addGrade,
  applyText,
  applyTextStyle,
  colour,
  num,
  setVars,
  textProps,
  textStyleProps,
} from '../../kit/props'
import type {FormName} from './shapes'
import {COUNT, forms, word} from './shapes'
import {fragment, vertex} from './shaders'
import state from './state.json'

/**
 * One draw call of points. Every point knows its place in all four forms, and
 * the vertex shader moves it between them, so the whole morph is one number:
 * `form`, from 0 to 3, on the timeline.
 */
studio.initialize(demoStudio('Particle morph', httpVersionsProvider))

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Particle morph',
  description:
    'Drag <strong>form</strong> on Particles, or scrub the playhead. The last form is text: change <strong>word</strong> and the points spell it. <strong>Forms</strong> picks the shapes.',
  markup: `
    <h2 class="headline"></h2>
    <div class="label"><b></b><span></span></div>
  `,
  css: `
    .pg-shell { background: radial-gradient(ellipse 80% 70% at var(--glow-x) var(--glow-y), var(--glow), var(--edge) 75%); }
    .pg-page canvas { mix-blend-mode: var(--blend); }
    .headline {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      margin: 0;
      font-size: calc(7cqw * var(--size, 1));
      text-align: center;
      white-space: pre-line;
      pointer-events: none;
    }
    .label {
      position: absolute;
      left: 22px;
      right: 22px;
      bottom: 14px;
      display: flex;
      justify-content: space-between;
      font-size: calc(12px * var(--size, 1));
    }
    .label b { color: var(--name); font-weight: 500; }
  `,
})

const project = getProject('Particle morph', {state})
const sheet = project.sheet('Points')

const formNames = {
  sphere: 'Sphere',
  knot: 'Knot',
  field: 'Field',
  word: 'Word',
  cube: 'Cube',
  torus: 'Torus',
  helix: 'Helix',
  galaxy: 'Galaxy',
  heart: 'Heart',
}
const pointShapes = {
  dot: 'Dot',
  square: 'Square',
  ring: 'Ring',
  spark: 'Spark',
  dash: 'Dash',
}

const particles = sheet.object('Particles', {
  form: num(0, 0, 3),
  word: types.string('MORPH'),
  stagger: num(1.3, 0, 4),
  turbulence: num(0.09, 0, 1),
  swirl: num(1.1, -4, 4),
  size: num(1.9, 0.5, 40),
  sizeSpread: num(1.1, 0, 8),
  amount: num(1, 0, 1),
  opacity: num(1, 0, 1),
  shape: types.stringLiteral('dot', pointShapes),
})
// The stops `form` travels through: 0 is the first, 3 the last.
const stops = sheet.object('Forms', {
  first: types.stringLiteral('sphere', formNames),
  second: types.stringLiteral('knot', formNames),
  third: types.stringLiteral('field', formNames),
  fourth: types.stringLiteral('word', formNames),
  scale: num(1, 0, 3),
  stretch: types.compound({
    x: num(1, 0, 3),
    y: num(1, 0, 3),
    z: num(1, 0, 3),
  }),
  knotWinds: types.number(2, {range: [1, 9], nudgeMultiplier: 1}),
  knotLobes: types.number(3, {range: [1, 12], nudgeMultiplier: 1}),
})
const forces = sheet.object('Forces', {
  explode: num(0, 0, 2),
  fall: num(0, -2, 2),
  wave: num(0, 0, 1),
  waveLength: num(3, 0.5, 20, 'waves across'),
  snapToGrid: num(0, 0, 0.4),
  noiseScale: num(1.3, 0, 8),
  speed: num(1, 0, 6),
  pointerPush: num(1, -3, 4),
  pointerWidth: num(1, 0.2, 5),
})
const view = sheet.object('Camera', {
  distance: num(4.2, 1.5, 10),
  tilt: num(18, -90, 90),
  spin: num(0, -720, 720),
  autoSpin: num(0.12, -2, 2),
  roll: num(0, -180, 180),
  x: num(0, -3, 3),
  y: num(0, -3, 3),
  focus: num(3.5, 0.5, 10),
  blur: num(0.35, 0, 3),
})
const color = sheet.object('Colour', {
  cold: types.rgba({r: 0.55, g: 0.72, b: 1, a: 1}),
  hot: types.rgba({r: 1, g: 0.36, b: 0.12, a: 1}),
  heat: num(0, 0, 1),
  top: colour('#c88cff'),
  topAmount: num(0, 0, 1),
  rainbow: num(0, 0, 1),
  // Light glows on a dark page. Ink is for a light one.
  medium: types.stringLiteral('light', {light: 'Light', ink: 'Ink'}),
})
const background = sheet.object('Page / Background', {
  glow: colour('#11131a'),
  edge: colour('#050608'),
  glowX: num(44, 0, 100),
  glowY: num(30, 0, 100),
})
const headline = sheet.object(
  'Page / Headline',
  // Empty by default. It lies over the points.
  textProps({
    text: '',
    color: '#ffffff',
    weight: 600,
    tracking: -0.05,
    leading: 0.95,
  }),
)
const readout = sheet.object('Page / Readout', {
  nameColor: colour('#ffffff'),
  ...textStyleProps({
    color: '#ffffff',
    alpha: 0.55,
    weight: 400,
    leading: 16 / 12,
    font: 'mono',
  }),
})
addGrade(shell, sheet)

const gl = getGl(canvas, {alpha: false})
const program = createProgram(gl, vertex, fragment)
gl.bindVertexArray(gl.createVertexArray())
const buffers = [0, 1, 2, 3].map((location) => {
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(location)
  gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0)
  return buffer
})
gl.enable(gl.BLEND)
gl.blendFunc(gl.ONE, gl.ONE)

const stopKeys = ['first', 'second', 'third', 'fourth'] as const
const [label, coordinate] = Array.from(
  shell.stage.querySelectorAll<HTMLElement>('.label > *'),
)
const uploaded = ['', '', '', '']
/** Works out the points of each stop again, if what it shows has changed. */
function uploadForms({fontLoaded = false} = {}) {
  const {knotWinds, knotLobes, ...shapes} = stops.value
  const knot = [Math.round(knotWinds), Math.round(knotLobes)] as const
  stopKeys.forEach((key, i) => {
    const name: FormName = shapes[key]
    const isWord = name === 'word'
    const id = `${name} ${isWord ? particles.value.word : ''}${
      name === 'knot' ? knot : ''
    }`
    if (id === uploaded[i] && !(isWord && fontLoaded)) return
    uploaded[i] = id
    const points = isWord
      ? word(particles.value.word)
      : name === 'knot'
        ? forms.knot(...knot)
        : forms[name]()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i])
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
  })
}
const showForm = () => {
  const {form} = particles.value
  label.textContent = formNames[stops.value[stopKeys[Math.round(form)]]]
  coordinate.textContent = form.toFixed(2)
}
for (const object of [particles, stops]) {
  object.onValuesChange(() => {
    uploadForms()
    showForm()
  })
}
// The word is drawn with Geist, so draw it again once the font is here.
void document.fonts
  .load('800 100px Geist')
  .then(() => uploadForms({fontLoaded: true}))

background.onValuesChange((v) => {
  setVars(shell.root, {
    '--glow': v.glow,
    '--edge': v.edge,
    '--glow-x': `${v.glowX}%`,
    '--glow-y': `${v.glowY}%`,
  })
})
const headlineElement = shell.stage.querySelector<HTMLElement>('.headline')!
headline.onValuesChange((v) => applyText(headlineElement, v))
const readoutElement = shell.stage.querySelector<HTMLElement>('.label')!
readout.onValuesChange((v) => {
  setVars(readoutElement, {'--name': v.nameColor})
  applyTextStyle(readoutElement, v)
})

const pointer = {x: 0, y: 0, force: 0, clientX: -1, clientY: -1}
addEventListener('pointermove', ({clientX, clientY}) => {
  Object.assign(pointer, {clientX, clientY, force: 1})
})

let time = 0
loop((_, delta) => {
  if (!prefersReducedMotion) time += delta * forces.value.speed
  const ratio = fitCanvas(canvas)
  const {width, height} = canvas
  const area = shell.freeArea()
  const camera = view.value
  const {distance} = camera
  const {scale, stretch} = stops.value
  const names = stopKeys.map((key) => stops.value[key])
  const isInk = color.value.medium === 'ink'

  // A perspective frustum fitted to the free area and widened to the canvas.
  const f = 2.1 * Math.min(1, area.width / area.height / 1.9)
  const unit = (area.height * ratio) / 2
  const centerX = (area.x + area.width / 2) * ratio
  const centerY = (area.y + area.height / 2) * ratio
  const [near, far] = [0.1, 50]
  const projection = [
    (f * unit * 2) / width,
    0,
    0,
    0,
    0,
    (f * unit * 2) / height,
    0,
    0,
    1 - (2 * centerX) / width,
    (2 * centerY) / height - 1,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * far * near) / (near - far),
    0,
  ]

  const targetX =
    (((pointer.clientX - area.x) / area.height) * 2 -
      area.width / area.height) *
    (distance / f)
  const targetY =
    -(((pointer.clientY - area.y) / area.height) * 2 - 1) * (distance / f)
  const follow = 1 - Math.exp(-delta * 7)
  pointer.x += (targetX - pointer.x) * follow
  pointer.y += (targetY - pointer.y) * follow

  gl.viewport(0, 0, width, height)
  const paper = isInk ? 1 : 0
  gl.clearColor(paper, paper, paper, 1)
  gl.blendEquation(isInk ? gl.FUNC_REVERSE_SUBTRACT : gl.FUNC_ADD)
  setVars(shell.root, {'--blend': isInk ? 'multiply' : 'screen'})
  gl.clear(gl.COLOR_BUFFER_BIT)
  program.use()
  program.set({
    uProjection: projection,
    uTime: time,
    uForm: particles.value.form,
    uStagger: particles.value.stagger,
    uTurbulence: particles.value.turbulence,
    uSwirl: particles.value.swirl,
    uSize: particles.value.size * ratio * (area.height / 420) ** 0.5,
    uOpacity: particles.value.opacity,
    uSpin: (camera.spin * Math.PI) / 180 + time * camera.autoSpin,
    uTilt: (camera.tilt * Math.PI) / 180,
    uRoll: (camera.roll * Math.PI) / 180,
    uPan: [camera.x, camera.y],
    uDistance: distance,
    uFocus: camera.focus,
    uBlur: camera.blur,
    // The word and the field face the camera, so they stay readable.
    uTurns: names.map((name) =>
      name === 'word' || name === 'field' ? 0 : name === 'knot' ? 0.8 : 1,
    ),
    uRolls: names.map((name) => (name === 'field' ? 1 : 0)),
    uStretch: [stretch.x * scale, stretch.y * scale, stretch.z * scale],
    uAmount: particles.value.amount,
    uSizeSpread: particles.value.sizeSpread,
    uShape: Object.keys(pointShapes).findIndex(
      (shape) => shape === particles.value.shape,
    ),
    uExplode: forces.value.explode,
    uFall: forces.value.fall,
    uWave: forces.value.wave,
    uWaveLength: forces.value.waveLength,
    uSnap: forces.value.snapToGrid,
    uNoiseScale: forces.value.noiseScale,
    uPush: forces.value.pointerPush,
    uPushWidth: forces.value.pointerWidth,
    uInk: isInk,
    uHeat: color.value.heat,
    uTop: color.value.top,
    uTopAmount: color.value.topAmount,
    uRainbow: color.value.rainbow,
    uCold: color.value.cold,
    uHot: color.value.hot,
    uPointer: [pointer.x, pointer.y, pointer.force],
  })
  gl.drawArrays(gl.POINTS, 0, COUNT)
})

void addPlayback(shell, sheet, {loop: true, still: 0})
