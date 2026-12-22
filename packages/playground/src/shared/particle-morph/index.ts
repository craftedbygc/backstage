import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createProgram, fitCanvas, getGl, loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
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
    'Drag <strong>form</strong> on Particles, or scrub the playhead. The last form is text: change <strong>word</strong> and the points spell it.',
  markup: `
    <div class="label"><b></b><span></span></div>
  `,
  css: `
    .pg-shell { background: radial-gradient(ellipse 80% 70% at 44% 30%, #11131a, #050608 75%); }
    .pg-page canvas { mix-blend-mode: screen; }
    .label {
      position: absolute;
      left: 22px;
      right: 22px;
      bottom: 14px;
      display: flex;
      justify-content: space-between;
      color: rgba(255, 255, 255, 0.55);
      font: 400 12px/16px var(--pg-mono);
    }
    .label b { color: #fff; font-weight: 500; }
  `,
})

const project = getProject('Particle morph', {state})
const sheet = project.sheet('Points')

const fine = {nudgeMultiplier: 0.01}
const particles = sheet.object('Particles', {
  form: types.number(0, {range: [0, 3], ...fine}),
  word: types.string('MORPH'),
  stagger: types.number(1.3, {range: [0, 4], ...fine}),
  turbulence: types.number(0.09, {range: [0, 1], ...fine}),
  swirl: types.number(1.1, {range: [-4, 4], ...fine}),
  size: types.number(1.9, {range: [0.5, 8], ...fine}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})
const view = sheet.object('Camera', {
  distance: types.number(4.2, {range: [1.5, 10], ...fine}),
  tilt: types.number(18, {range: [-90, 90]}),
  spin: types.number(0, {range: [-720, 720]}),
  focus: types.number(3.5, {range: [0.5, 10], ...fine}),
  blur: types.number(0.35, {range: [0, 3], ...fine}),
})
const color = sheet.object('Colour', {
  cold: types.rgba({r: 0.55, g: 0.72, b: 1, a: 1}),
  hot: types.rgba({r: 1, g: 0.36, b: 0.12, a: 1}),
})

const gl = getGl(canvas, {alpha: false})
const program = createProgram(gl, vertex, fragment)
gl.bindVertexArray(gl.createVertexArray())
const buffers = [forms.sphere(), forms.knot(), forms.field(), word('')].map(
  (points, location) => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0)
    return buffer
  },
)
gl.enable(gl.BLEND)
gl.blendFunc(gl.ONE, gl.ONE)

let currentWord = ''
const names = ['Sphere', 'Knot', 'Field', 'Word']
const [label, coordinate] = Array.from(
  shell.stage.querySelectorAll<HTMLElement>('.label > *'),
)
const uploadWord = () => {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[3])
  gl.bufferData(gl.ARRAY_BUFFER, word(currentWord), gl.STATIC_DRAW)
}
particles.onValuesChange((v) => {
  label.textContent = names[Math.round(v.form)]
  coordinate.textContent = v.form.toFixed(2)
  if (v.word === currentWord) return
  currentWord = v.word
  uploadWord()
})
// The word is drawn with Geist, so draw it again once the font is here.
void document.fonts.load('800 100px Geist').then(uploadWord)

const pointer = {x: 0, y: 0, force: 0, clientX: -1, clientY: -1}
addEventListener('pointermove', ({clientX, clientY}) => {
  Object.assign(pointer, {clientX, clientY, force: 1})
})

let time = 0
loop((_, delta) => {
  if (!prefersReducedMotion) time += delta
  const ratio = fitCanvas(canvas)
  const {width, height} = canvas
  const area = shell.freeArea()
  const {distance, tilt, spin, focus, blur} = view.value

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
  gl.clearColor(0, 0, 0, 1)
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
    uSpin: (spin * Math.PI) / 180 + time * 0.12,
    uTilt: (tilt * Math.PI) / 180,
    uDistance: distance,
    uFocus: focus,
    uBlur: blur,
    uCold: color.value.cold,
    uHot: color.value.hot,
    uPointer: [pointer.x, pointer.y, pointer.force],
  })
  gl.drawArrays(gl.POINTS, 0, COUNT)
})

void addPlayback(shell, sheet, {loop: true, still: 0})
