import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createFullscreenShader, fitCanvas, loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {css, markup} from './scene'
import {silk} from './silk.glsl'
import state from './state.json'

/**
 * A hero section over a fragment shader, in plain WebGL 2 (`kit/gl.ts`).
 *
 * Each Backstage object is a group of uniforms: every frame reads `object.value`
 * and hands it to the shader, so anything you can drag in Details you can also
 * keyframe.
 */
studio.initialize(demoStudio('Shader hero', httpVersionsProvider))

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Shader hero',
  description:
    'Select <strong>Silk</strong> or <strong>Light</strong> and drag any value: they are uniforms of the shader behind the page.',
  markup,
  css,
})
const $ = (selector: string) =>
  shell.stage.querySelector<HTMLElement>(selector)!

const project = getProject('Shader hero', {state})
const sheet = project.sheet('Hero')

const fine = {nudgeMultiplier: 0.01}
const cloth = sheet.object('Silk', {
  scale: types.number(0.74, {range: [0.1, 3], ...fine}),
  folds: types.number(0.92, {range: [0, 2], ...fine}),
  depth: types.number(0.46, {range: [0, 1.5], ...fine}),
  twist: types.number(-0.5, {range: [-3.14, 3.14], ...fine}),
  speed: types.number(0.7, {range: [0, 4], ...fine}),
  // Moves the cloth by hand, on top of `speed`.
  drift: types.number(0, {range: [-20, 20]}),
})
const light = sheet.object('Light', {
  angle: types.number(1.05, {range: [-3.14, 3.14], ...fine}),
  height: types.number(0.42, {range: [0.05, 2], ...fine}),
  gloss: types.number(0.34, {range: [0, 1], ...fine}),
  intensity: types.number(1.1, {range: [0, 3], ...fine}),
})
const color = sheet.object('Colour', {
  shadow: types.rgba({r: 0.012, g: 0.016, b: 0.03, a: 1}),
  body: types.rgba({r: 0.27, g: 0.31, b: 0.4, a: 1}),
  sheen: types.rgba({r: 1, g: 0.93, b: 0.86, a: 1}),
  iridescence: types.number(0.62, {range: [0, 1.5], ...fine}),
})
const finish = sheet.object('Finish', {
  reveal: types.number(1, {range: [0, 1], ...fine}),
  vignette: types.number(0.55, {range: [0, 1], ...fine}),
  grain: types.number(0.045, {range: [0, 0.3], ...fine}),
})

const headline = sheet.object('Page / Headline', {
  first: types.string('Render while'),
  second: types.string('you sleep.'),
  size: types.number(10.4, {range: [3, 16]}),
  tracking: types.number(-0.055, {range: [-0.12, 0.2], ...fine}),
  reveal: types.number(1, {range: [0, 1], ...fine}),
})
const details = sheet.object('Page / Details', {
  text: types.string(
    'Send a scene at midnight. Wake up to finished frames, for a tenth of the daytime price.',
  ),
  button: types.string('Start a render'),
  opacity: types.number(1, {range: [0, 1], ...fine}),
  nav: types.number(1, {range: [0, 1], ...fine}),
})

const lines = Array.from(
  shell.stage.querySelectorAll<HTMLElement>('.line span'),
)
headline.onValuesChange((v) => {
  lines[0].textContent = v.first
  lines[1].textContent = v.second
  const h2 = $('h2')
  h2.style.setProperty('--size', String(v.size))
  h2.style.setProperty('--tracking', String(v.tracking))
  lines.forEach((line, i) => {
    // One prop reveals both lines, the second a little later.
    const progress = Math.min(Math.max(v.reveal * 1.35 - i * 0.35, 0), 1)
    line.style.transform = `translateY(${(1 - progress) * 118}%) rotate(${
      (1 - progress) * 4
    }deg)`
  })
})
details.onValuesChange((v) => {
  $('.site p').textContent = v.text
  $('.cta').textContent = v.button
  $('.site').style.setProperty('--row', String(v.opacity))
  $('.site').style.setProperty('--nav', String(v.nav))
})

const {draw} = createFullscreenShader(canvas, silk)
const pointer = {x: 0, y: 0, force: 0, targetX: 0, targetY: 0, target: 0}
addEventListener('pointermove', (event) => {
  const {x, y, width, height} = shell.freeArea()
  pointer.targetX = (event.clientX - x - width / 2) / (height / 2)
  pointer.targetY = -(event.clientY - y - height / 2) / (height / 2)
  // Not while it is over Studio.
  pointer.target = shell.root.contains(event.target as Node) ? 1 : 0
})

let time = 40
loop((_, delta) => {
  if (!prefersReducedMotion) time += delta * cloth.value.speed
  const follow = 1 - Math.exp(-delta * 5)
  pointer.x += (pointer.targetX - pointer.x) * follow
  pointer.y += (pointer.targetY - pointer.y) * follow
  pointer.force += (pointer.target - pointer.force) * follow

  const ratio = fitCanvas(canvas, 0.75)
  const area = shell.freeArea()
  draw({
    uResolution: [canvas.width, canvas.height],
    uCenter: [
      (area.x + area.width / 2) * ratio,
      canvas.height - (area.y + area.height / 2) * ratio,
    ],
    uUnit: (area.height / 2) * ratio,
    uTime: time,
    uPointer: [pointer.x, pointer.y],
    uPointerForce: pointer.force,
    uScale: cloth.value.scale,
    uFolds: cloth.value.folds,
    uDepth: cloth.value.depth,
    uTwist: cloth.value.twist,
    uDrift: cloth.value.drift,
    uLightAngle: light.value.angle,
    uLightHeight: light.value.height,
    uGloss: light.value.gloss,
    uIntensity: light.value.intensity,
    uShadow: color.value.shadow,
    uBody: color.value.body,
    uSheen: color.value.sheen,
    uIridescence: color.value.iridescence,
    uReveal: finish.value.reveal,
    uGrain: finish.value.grain,
    uVignette: finish.value.vignette,
  })
})

void addPlayback(shell, sheet)
