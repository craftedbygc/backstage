import {getProject, types} from '@unseenco/backstage'
import {controls} from '@unseenco/backstage/controls'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {fitCanvas, loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {
  addGrade,
  applyTextStyle,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {drawFlower} from './flower'
import {mountPanel, randomise} from './panel'
import {css, markup} from './scene'
import state from './state.json'

/**
 * A page whose visitors get controls of their own.
 *
 * `controls()` lists the props they may change and puts their values on top of
 * the saved ones. It comes with core, so a real site ships no Studio for this;
 * the demo loads it to show that the two don't get in each other's way.
 */
studio.initialize(demoStudio('Visitor controls', httpVersionsProvider))
// Opens the way a visitor would see it.
studio.ui.hide()

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Visitor controls',
  description:
    'The panel on the page is plain HTML on <code>controls()</code>. What you change stays with you: it is never saved to the project.',
  markup,
  css,
})
const $ = (selector: string) =>
  shell.stage.querySelector<HTMLElement>(selector)!

const project = getProject('Visitor controls', {state})
const sheet = project.sheet('Garden')

const flower = sheet.object('Flower', {
  form: types.stringLiteral(
    'ruffled',
    {round: 'Round', pointed: 'Pointed', ruffled: 'Ruffled'},
    {as: 'switch', label: 'Form'},
  ),
  petals: types.number(34, {
    range: [5, 90],
    nudgeMultiplier: 1,
    precision: 0,
    label: 'Petals',
  }),
  width: num(0.9, 0.12, 1.4, 'Width'),
  open: num(1, 0, 1, 'Open'),
  petal: colour('#ff5a36', 1, 'Colour'),
  heart: colour('#ffd166', 1, 'Heart'),
  sways: types.boolean(true, {label: 'Sways'}),
  length: num(1, 0.2, 2),
  curl: num(0.08, -0.6, 0.6),
  layers: num(0.72, 0, 1, 'layers (inner petals shorter)'),
  turn: num(0, -360, 360, 'turn °'),
  veins: num(0.7, 0, 1),
})
const ground = sheet.object('Page / Ground', {
  color: colour('#150a18', 1, 'Ground'),
  glow: num(0.3, 0, 1),
})
const name = sheet.object('Page / Name', {
  ...textProps({
    text: 'Rosalind',
    color: '#ffffff',
    alpha: 0.92,
    weight: 500,
    tracking: -0.06,
    leading: 0.9,
  }),
  text: types.string('Rosalind', {label: 'Name'}),
})
addGrade(shell, sheet)

name.onValuesChange((v) => {
  // `textContent`, since a link can carry any text.
  $('.name').textContent = v.text
  applyTextStyle($('.name'), v)
})
ground.onValuesChange((v) => setVars(shell.root, {'--ground': v.color}))
flower.onValuesChange((v) => setVars(shell.root, {'--petal': v.petal}))

const panel = controls([
  name.props.text,
  flower.props.form,
  flower.props.petals,
  flower.props.width,
  flower.props.open,
  flower.props.petal,
  flower.props.heart,
  ground.props.color,
  flower.props.sways,
])
// A shared link has the flower someone made.
panel.load(new URLSearchParams(location.search).get('flower'))
mountPanel($('.rows'), panel)

$('.surprise').onclick = () => randomise(panel)
$('.start-over').onclick = () => panel.reset()
$('.share').onclick = async () => {
  const url = new URL(location.href)
  url.searchParams.set('flower', JSON.stringify(panel))
  history.replaceState(null, '', url)
  let isCopied = true
  await navigator.clipboard.writeText(url.href).catch(() => (isCopied = false))
  $('.share').textContent = isCopied ? 'Copied' : 'It’s in the address bar'
  setTimeout(() => ($('.share').textContent = 'Copy link'), 1600)
}

const ctx = canvas.getContext('2d')!
let time = 0
loop((_, delta) => {
  const v = flower.value
  if (v.sways && !prefersReducedMotion) time += delta

  const scale = fitCanvas(canvas)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)

  // Next to the panel, or above it when there's no room.
  const area = shell.freeArea()
  const isNarrow = shell.stage.clientWidth <= 640
  const x = area.x + area.width * (isNarrow ? 0.5 : 0.39)
  const y = area.y + area.height * (isNarrow ? 0.27 : 0.5)
  const radius = isNarrow
    ? Math.min(area.width * 0.46, area.height * 0.25)
    : Math.min(area.width * 0.32, area.height * 0.5)

  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 2)
  const {r, g, b} = v.petal
  const rgb = [r, g, b].map((part) => Math.round(part * 255)).join(' ')
  glow.addColorStop(0, `rgb(${rgb} / ${ground.value.glow * v.open})`)
  glow.addColorStop(1, `rgb(${rgb} / 0)`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)

  drawFlower(ctx, v, {x, y, radius, time})
})
void addPlayback(shell, sheet, {still: 4})
