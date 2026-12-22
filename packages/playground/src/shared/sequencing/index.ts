import {getProject, onChange, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {ECHOES, SLICES, backdrop, css} from './scene'
import state from './state.json'

/**
 * A keyframed sequence loaded from `state.json`, the way a shipped page would
 * load it, and played with `sheet.sequence.play()`.
 *
 * Seven objects drive a type animation. The font is variable, so even its
 * weight is a number to keyframe.
 */
studio.initialize(demoStudio('Sequencing', httpVersionsProvider))

const project = getProject('Sequencing', {state})
const sheet = project.sheet('Ident')

const shell = mountDemoShell({
  studio,
  title: 'Sequencing',
  description:
    'Press space to play, then drag keyframes in the sequencer. The page plays the same sequence with <code>sheet.sequence.play()</code>.',
  backdrop,
  breakout: 0.3,
  markup:
    '<div class="credits"><span class="tagline"></span><span class="counter"></span></div>',
  css,
})
const {element: frame} = shell.addFrame(1240, 440, {maxScale: 4})
const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!

const fine = {nudgeMultiplier: 0.01}
// A string prop tweens however you like: this one types itself out.
const typewriter = (from: string, to: string, progress: number) =>
  to.startsWith(from)
    ? to.slice(
        0,
        Math.round(from.length + (to.length - from.length) * progress),
      )
    : from

const word = sheet.object('Word', {
  text: types.string('OVERDRIVE'),
  scale: types.number(1, {range: [0.2, 8], ...fine}),
  tracking: types.number(-0.06, {range: [-0.15, 0.6], ...fine}),
  y: types.number(0, {range: [-300, 300]}),
})
// A bump in the weight that travels through the letters.
const weight = sheet.object('Weight', {
  base: types.number(500, {range: [100, 900]}),
  peak: types.number(500, {range: [100, 900]}),
  position: types.number(0, {range: [-0.5, 1.5], ...fine}),
  width: types.number(0.28, {range: [0.02, 1], ...fine}),
})
const slices = sheet.object('Slices', {
  slip: types.number(0, {range: [-1, 1], ...fine}),
  frequency: types.number(1.7, {range: [0, 12], ...fine}),
  phase: types.number(0, {range: [-10, 10], ...fine}),
})
const echo = sheet.object('Echo', {
  spread: types.number(0, {range: [0, 1], ...fine}),
  squash: types.number(0.62, {range: [0.1, 1], ...fine}),
  drift: types.number(0, {range: [-1, 1], ...fine}),
})
const panel = sheet.object('Panel', {
  cover: types.number(1, {range: [0, 1], ...fine}),
  color: types.rgba({r: 0.84, g: 1, b: 0.16, a: 1}),
  flash: types.number(0, {range: [0, 1], ...fine}),
})
const credits = sheet.object('Credits', {
  text: types.string('Everything moves. Nothing is late.', {
    interpolate: typewriter,
  }),
  color: types.rgba({r: 0.16, g: 0, b: 0.84, a: 1}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})

const holder = document.createElement('div')
holder.className = 'word'
frame.appendChild(holder)

const row = () => {
  const element = document.createElement('div')
  holder.appendChild(element)
  return element
}
const echoes = ECHOES.map((step) => ({step, element: row()}))
// The word is drawn once per slice, each copy clipped to its own strip.
const strips = Array.from({length: SLICES}, (_, i) => {
  const element = row()
  const size = 100 / SLICES
  // A hair of overlap, or the seams show.
  element.style.clipPath = `inset(${i * size - 0.15}% -300% ${
    100 - (i + 1) * size - 0.15
  }% -300%)`
  return element
})
const rows = [...strips, ...echoes.map(({element}) => element)]

let text = ''
let count = 1
function layOut() {
  const {text: next, scale, tracking, y} = word.value
  if (next !== text) {
    text = next
    const letters = Array.from(next || ' ')
    count = letters.length
    for (const element of rows) {
      element.replaceChildren(
        ...letters.map((letter) => {
          const span = document.createElement('span')
          span.className = 'letter'
          span.textContent = letter
          return span
        }),
      )
    }
    setWeights()
  }
  holder.style.setProperty('--tracking', String(tracking))

  const {slip, frequency, phase} = slices.value
  strips.forEach((element, i) => {
    const offset = Math.sin((i / SLICES) * frequency * 6.283 + phase) * slip
    element.style.transform = `translate(-50%, ${y}px) translateX(${
      offset * 900
    }px) scale(${scale})`
  })

  const {spread, squash, drift} = echo.value
  let edge = 82
  for (let i = 1; i <= 3; i++) {
    const height = squash ** i
    const center = edge + 15 + 79 * height
    edge = center + 79 * height
    for (const {step, element} of echoes) {
      if (Math.abs(step) !== i) continue
      const side = Math.sign(step)
      const top = y + side * center * spread
      element.style.transform = `translate(-50%, ${top}px) translateX(${
        side * i * drift * 260
      }px) scale(${scale}, ${scale * (1 + (height - 1) * spread)})`
      element.style.visibility = spread > 0.002 ? '' : 'hidden'
    }
  }
}

function setWeights() {
  const {base, peak, position, width} = weight.value
  for (let i = 0; i < count; i++) {
    const distance = (i / Math.max(count - 1, 1) - position) / width
    const value = base + (peak - base) * Math.exp(-distance * distance)
    for (const element of rows) {
      const letter = element.children[i] as HTMLElement
      letter.style.setProperty('--w', value.toFixed(0))
    }
  }
}

word.onValuesChange(layOut)
slices.onValuesChange(layOut)
echo.onValuesChange(layOut)
weight.onValuesChange(setWeights)
panel.onValuesChange(({cover, color, flash}) => {
  shell.page.style.setProperty('--cover', String(cover))
  shell.page.style.setProperty('--panel', color.toString())
  shell.page.style.setProperty('--flash', String(flash))
})
credits.onValuesChange((v) => {
  $('.tagline').textContent = v.text
  $('.credits').style.setProperty('--credits', v.color.toString())
  $('.credits').style.setProperty('--credits-opacity', String(v.opacity))
})

const {sequence} = sheet
onChange(sequence.pointer.position, (position) => {
  $('.counter').textContent = `${position.toFixed(2)}s`
})

let rate = 1
void addPlayback(shell, sheet, {rate: () => rate}).then(({play}) => {
  shell.addAction('Half speed', (button) => {
    rate = rate === 1 ? 0.5 : 1
    button.setAttribute('aria-pressed', String(rate !== 1))
    play()
  })
})
