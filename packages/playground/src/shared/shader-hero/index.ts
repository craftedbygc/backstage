import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createFullscreenShader, fitCanvas, loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {
  addGrade,
  applyPlace,
  applyText,
  applyTextStyle,
  colour,
  num,
  placeProps,
  setVars,
  textProps,
  textStyleProps,
} from '../../kit/props'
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

const patterns = {
  silk: 'Silk',
  pleats: 'Pleats',
  rings: 'Rings',
  creases: 'Creases',
  quilt: 'Quilt',
}

const cloth = sheet.object('Silk', {
  pattern: types.stringLiteral('silk', patterns),
  scale: num(0.74, 0.1, 6),
  folds: num(0.92, 0, 2),
  layers: types.number(5, {range: [0, 9], nudgeMultiplier: 1}),
  depth: num(0.46, 0, 3),
  twist: num(-0.5, -3.14, 3.14),
  stretch: types.compound({x: num(1, 0.05, 4), y: num(1, 0.05, 4)}),
  offset: types.compound({x: num(0, -5, 5), y: num(0, -5, 5)}),
  mirrors: types.number(0, {range: [0, 12], nudgeMultiplier: 1}),
  weave: num(0, 0, 1),
  speed: num(0.7, 0, 4),
  // Moves the cloth by hand, on top of `speed`.
  drift: types.number(0, {range: [-20, 20]}),
  pointerDent: num(1, -3, 3),
})
const light = sheet.object('Light', {
  angle: num(1.05, -3.14, 3.14),
  height: num(0.42, 0.05, 2),
  gloss: num(0.34, 0, 1),
  intensity: num(1.1, 0, 3),
})
const fillLight = sheet.object('Light / Second', {
  color: colour('#ff4a1c'),
  power: num(0, 0, 3),
  angle: num(-2.2, -3.14, 3.14),
  height: num(0.5, 0.05, 2),
})
const color = sheet.object('Colour', {
  shadow: types.rgba({r: 0.012, g: 0.016, b: 0.03, a: 1}),
  body: types.rgba({r: 0.27, g: 0.31, b: 0.4, a: 1}),
  sheen: types.rgba({r: 1, g: 0.93, b: 0.86, a: 1}),
  crest: colour('#ff4a1c'),
  crestAmount: num(0, 0, 1),
  iridescence: num(0.62, 0, 3),
  rainbowShift: num(0, 0, 1),
  rainbowBands: num(1, 0, 6),
})
const finish = sheet.object('Finish', {
  reveal: num(1, 0, 1),
  exposure: num(1, 0, 4),
  vignette: num(0.55, 0, 1),
  grain: num(0.045, 0, 0.3),
  posterise: types.number(0, {range: [0, 12], label: 'posterise (steps)'}),
  pixelSize: types.number(0, {range: [0, 80]}),
})

const nav = sheet.object('Page / Navigation', {
  logo: types.string('Nightshift'),
  links: types.string('Engines, Pricing, Docs', {
    label: 'links (comma separated)',
  }),
  login: types.string('Sign in'),
  color: colour('#f4f2ee'),
  linkColor: colour('#f4f2ee', 0.72),
  ...placeProps(),
})
const headline = sheet.object('Page / Headline', {
  first: types.string('Render while'),
  second: types.string('you sleep.'),
  reveal: num(1, 0, 1),
  ...textStyleProps({
    color: '#f4f2ee',
    weight: 500,
    tracking: -0.055,
    leading: 0.94,
  }),
  secondColor: colour('#f4f2ee'),
})
const details = sheet.object('Page / Details', {
  opacity: num(1, 0, 1),
})
const copy = sheet.object('Page / Copy', {
  ...textProps({
    text: 'Send a scene at midnight. Wake up to finished frames, for a tenth of the daytime price.',
    color: '#f4f2ee',
    alpha: 0.86,
    weight: 400,
    tracking: -0.01,
    leading: 1.4,
  }),
  halo: num(1, 0, 1, 'dark halo'),
})
const button = sheet.object('Page / Button', {
  fill: colour('#f4f2ee'),
  radius: num(99, 0, 99),
  ...textProps({
    text: 'Start a render',
    color: '#0b0a0d',
    weight: 500,
    leading: 1,
  }),
})
addGrade(shell, sheet)

nav.onValuesChange((v) => {
  const element = $('.site nav')
  $('.logo span').textContent = v.logo
  $('.login').textContent = v.login
  $('.links').replaceChildren(
    ...v.links.split(',').map((name) => {
      const link = document.createElement('span')
      link.textContent = name.trim()
      return link
    }),
  )
  setVars(element, {'--ink': v.color, '--quiet': v.linkColor})
  applyPlace(element, v)
})
const lines = Array.from(
  shell.stage.querySelectorAll<HTMLElement>('.line span'),
)
headline.onValuesChange((v) => {
  lines[0].textContent = v.first
  lines[1].textContent = v.second
  lines[1].style.color = v.secondColor.toString()
  applyTextStyle($('h2'), v)
  lines.forEach((line, i) => {
    // One prop reveals both lines, the second a little later.
    const progress = Math.min(Math.max(v.reveal * 1.35 - i * 0.35, 0), 1)
    line.style.transform = `translateY(${(1 - progress) * 118}%) rotate(${
      (1 - progress) * 4
    }deg)`
  })
})
details.onValuesChange((v) => {
  setVars($('.row'), {'--row': v.opacity})
})
copy.onValuesChange((v) => {
  setVars($('.site p'), {'--halo': v.halo})
  applyText($('.site p'), v)
})
button.onValuesChange((v) => {
  setVars($('.cta'), {'--fill': v.fill, '--radius': `${v.radius}px`})
  applyText($('.cta'), v)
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
  const silkValue = cloth.value
  if (!prefersReducedMotion) time += delta * silkValue.speed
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
    uPattern: Object.keys(patterns).findIndex(
      (name) => name === silkValue.pattern,
    ),
    uScale: silkValue.scale,
    uFolds: silkValue.folds,
    uLayers: Math.round(silkValue.layers),
    uDepth: silkValue.depth,
    uTwist: silkValue.twist,
    uStretch: [silkValue.stretch.x, silkValue.stretch.y],
    uOffset: [silkValue.offset.x, silkValue.offset.y],
    uMirrors: Math.round(silkValue.mirrors),
    uWeave: silkValue.weave,
    uDrift: silkValue.drift,
    uDent: silkValue.pointerDent,
    uLightAngle: light.value.angle,
    uLightHeight: light.value.height,
    uGloss: light.value.gloss,
    uIntensity: light.value.intensity,
    uFillColor: fillLight.value.color,
    uFill: fillLight.value.power,
    uFillAngle: fillLight.value.angle,
    uFillHeight: fillLight.value.height,
    uShadow: color.value.shadow,
    uBody: color.value.body,
    uSheen: color.value.sheen,
    uCrest: color.value.crest,
    uCrestAmount: color.value.crestAmount,
    uIridescence: color.value.iridescence,
    uFilmShift: color.value.rainbowShift,
    uFilmBands: color.value.rainbowBands,
    uReveal: finish.value.reveal,
    uExposure: finish.value.exposure,
    uGrain: finish.value.grain,
    uVignette: finish.value.vignette,
    uPosterise: Math.round(finish.value.posterise),
    uPixels: finish.value.pixelSize * ratio,
  })
})

void addPlayback(shell, sheet)
