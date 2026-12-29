import {getProject, types} from '@unseenco/backstage/core-lite'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio-lite'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {addPageProps} from './props'
import {css, markup, PAGE} from './scene'
import savedState from './state.json'

/**
 * Backstage Lite: `core-lite` and `studio-lite`, for sites that only need
 * editable values. It has props, variants and the saved state, but no sequencer.
 */
const PROJECT_ID = 'Backstage Lite'

/** `?layout=` tries the ways to show Studio. */
const layouts = [
  {id: 'panes', label: 'All panes'},
  {id: 'single-pane', label: 'Single pane'},
  {id: 'details-only', label: 'For visitors'},
] as const
const params = new URLSearchParams(location.search)
const layoutIndex = Math.max(
  layouts.findIndex(({id}) => id === params.get('layout')),
  0,
)
const layout = layouts[layoutIndex].id

studio.initialize({...demoStudio(PROJECT_ID, httpVersionsProvider), layout})

const project = getProject(PROJECT_ID, {state: savedState})
const sheet = project.sheet('Card page')
sheet.declareSequenceVariants(['default', 'night'])

const shell = mountDemoShell({
  studio,
  sequencer: false,
  outline: layout === 'panes',
  title: 'Backstage Lite',
  description: {
    panes:
      'Select <strong>Card</strong> or <strong>Light</strong> and edit it. Pick <strong>night</strong> in the outline: it keeps its own values. The JSON is all your site has to ship.',
    'single-pane':
      'Every object is a folder in one pane. Open <strong>Card</strong> and edit it, or drag the pane to another corner.',
    'details-only':
      'What visitors get when a site lets them change it: only the pane. Their changes stay in their own browser.',
  }[layout],
  css,
  breakout: 0,
})
const {element: frame} = shell.addFrame(PAGE.width, PAGE.height)
frame.innerHTML = markup
const $ = (selector: string) => frame.querySelector<HTMLElement>(selector)!

const angle = {range: [-180, 180] as [number, number], nudgeMultiplier: 0.5}
const amount = {range: [0, 1] as [number, number], nudgeMultiplier: 0.01}

const card = sheet.object('Card', {
  name: types.string('Marguerite Osei'),
  weight: types.string('28 g'),
  metal: types.rgba({r: 0.71, g: 0.72, b: 0.71, a: 1}),
  polish: types.number(0.85, amount),
  engraving: types.rgba({r: 0.1, g: 0.11, b: 0.11, a: 0.86}),
  tilt: types.number(20, angle),
  turn: types.number(-16, angle),
  roll: types.number(-5, angle),
  x: types.number(0, {range: [-600, 600], nudgeMultiplier: 1}),
  height: types.number(60, {range: [0, 240], nudgeMultiplier: 1}),
})
const light = sheet.object('Light', {
  angle: types.number(-28, angle),
  colour: types.rgba({r: 1, g: 0.99, b: 0.96, a: 1}),
  pool: types.number(0.85, amount),
})
const page = sheet.object('Page', {
  headline: types.string('Stay put.'),
  background: types.rgba({r: 0.73, g: 0.78, b: 0.74, a: 1}),
  ink: types.rgba({r: 0.04, g: 0.16, b: 0.12, a: 1}),
})

addPageProps(sheet, shell, $, frame, card)

let timer = 0
type Rgb = {r: number; g: number; b: number}
/** For `rgb(var(--lamp) / 0.5)`: one colour prop at many opacities. */
const channels = ({r, g, b}: Rgb, dim = 1) =>
  [r, g, b].map((c) => Math.round(c * dim * 255)).join(' ')

// The pointer leans the card a few degrees, on top of the values from Studio.
const lean = {x: 0, y: 0, targetX: 0, targetY: 0}

page.onValuesChange((v) => {
  const {style} = document.documentElement
  style.setProperty('--page', v.background.toString())
  style.setProperty('--ink', v.ink.toString())
  style.setProperty('--shade', channels(v.background, 0.28))
  $('.headline').textContent = v.headline
  showState()
})
light.onValuesChange((v) => {
  const {style} = document.documentElement
  style.setProperty('--lamp', channels(v.colour))
  style.setProperty('--pool', String(v.pool))
  render()
  showState()
})
card.onValuesChange((v) => {
  const el = $('.card')
  $('.name').textContent = v.name
  $('.weight').textContent = v.weight
  el.style.setProperty('--metal', v.metal.toString())
  el.style.setProperty('--polish', String(v.polish))
  el.style.setProperty('--cut', v.engraving.toString())
  render()
  showState()
})

function render() {
  const tilt = card.value.tilt + lean.y
  const turn = card.value.turn + lean.x
  const {roll, height, x} = card.value
  const el = $('.card')
  el.style.transform = `translate3d(${x}px, 0, ${height}px) rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg)`
  // A highlight moves twice as far as the surface that reflects it.
  el.style.setProperty(
    '--spin',
    String(light.value.angle + 2 * turn - 2 * tilt),
  )
  el.style.setProperty(
    '--band',
    String(29 + 0.9 * light.value.angle - 1.7 * turn + 0.5 * tilt),
  )
  // The lamp is up and to the left, so a higher card throws its shadow further.
  $('.shadow').style.transform = `translate(${x + height * 0.42 - turn}px, ${
    height * 0.95 + 26
  }px) rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg) scale(0.97)`
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  addEventListener('pointermove', (event) => {
    lean.targetX = (event.clientX / innerWidth - 0.5) * 16
    lean.targetY = (event.clientY / innerHeight - 0.5) * -11
  })
  let last = performance.now()
  const frameLoop = (now: number) => {
    const follow = 1 - Math.exp((last - now) / 180)
    last = now
    const dx = lean.targetX - lean.x
    const dy = lean.targetY - lean.y
    if (Math.abs(dx) + Math.abs(dy) > 0.01) {
      lean.x += dx * follow
      lean.y += dy * follow
      render()
    }
    requestAnimationFrame(frameLoop)
  }
  requestAnimationFrame(frameLoop)
}

/** Short objects stay on one line, or colours take up the whole view. */
function format(value: unknown, indent = ''): string {
  const flat = JSON.stringify(value)
  if (typeof value !== 'object' || value === null || flat.length < 42) {
    return flat.replace(/([:,])(?=[^\s])/g, '$1 ')
  }
  const inner = indent + '  '
  const isArray = Array.isArray(value)
  const rows = Object.entries(value).map(
    ([key, child]) =>
      inner + (isArray ? '' : `"${key}": `) + format(child, inner),
  )
  const [open, close] = isArray ? '[]' : '{}'
  return `${open}\n${rows.join(',\n')}\n${indent}${close}`
}

/**
 * The same JSON that Publish writes and `getProject(id, {state})` loads. Each
 * read adds a revision to the project's history, so wait until an edit is over.
 */
function showState() {
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    if (!project.isReady) return
    const state = studio.createContentOfSaveFile(PROJECT_ID)
    $('.file pre').textContent = format(state)
    const bytes = JSON.stringify(state).length
    $('.file header span').textContent = `${(bytes / 1000).toFixed(1)} kB`
  }, 120)
}
void project.ready.then(showState)

const nextLayout = layouts[(layoutIndex + 1) % layouts.length]
shell.addAction(nextLayout.label, () => {
  params.set('layout', nextLayout.id)
  location.search = params.toString()
})

// With Studio open the page shows the variant picked in the outline. Once it is
// hidden, the site chooses for itself.
const variantButton = shell.addAction(
  'Night',
  () => {
    const isNight = sheet.getActiveSequenceVariant() === 'night'
    sheet.setActiveSequenceVariant(isNight ? 'default' : 'night')
  },
  {primary: true},
)
variantButton.classList.add('variant')
// Named after the one it switches to, wherever the change came from.
light.onValuesChange((_, {variant}) => {
  variantButton.textContent = variant === 'night' ? 'Day' : 'Night'
})
