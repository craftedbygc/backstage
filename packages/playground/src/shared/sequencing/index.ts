import {getProject, onChange, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyText,
  colour,
  fonts,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {ECHOES, SLICES, backdrop, css} from './scene'
import state from './state.json'

/**
 * A keyframed sequence loaded from `state.json`, the way a shipped page would
 * load it, and played with `sheet.sequence.play()`.
 *
 * Seven objects drive a type animation. The font is variable, so even its
 * weight is a number to keyframe.
 */
studio.initialize(demoStudio('Sequencing', httpVersionsProvider, {tour: true}))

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

// What the agent can change is everything you can see: the word and its
// copies, the panel behind it, the page, and the two lines of small print.
const {
  text: _text,
  color: _color,
  opacity: _opacity,
  size: _size,
  leading: _leading,
  ...wordPlace
} = textProps({text: '', color: '#ffffff', weight: 500, leading: 1})
const word = sheet.object('Word', {
  text: types.string('OVERDRIVE'),
  scale: types.number(1, {range: [0.2, 8], ...fine}),
  tracking: types.number(-0.06, {range: [-0.15, 0.6], ...fine}),
  y: types.number(0, {range: [-300, 300]}),
  font: wordPlace.font,
  caps: wordPlace.caps,
  color: colour('#ffffff'),
  x: num(0, -900, 900),
  rotate: num(0, -180, 180),
  skew: num(0, -60, 60, 'skew °'),
  opacity: num(1, 0, 1),
  blur: num(0, 0, 40),
  outline: num(0, 0, 12, 'outline px'),
  hollow: types.boolean(false),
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
  count: num(SLICES, 1, 48, 'slices'),
})
const echo = sheet.object('Echo', {
  spread: types.number(0, {range: [0, 1], ...fine}),
  squash: types.number(0.62, {range: [0.1, 1], ...fine}),
  drift: types.number(0, {range: [-1, 1], ...fine}),
  count: num(ECHOES, 0, 6, 'copies per side'),
  gap: num(15, 0, 120, 'gap px'),
  color: colour('#ffffff'),
  opacity: num(1, 0, 1),
  fade: num(0, 0, 1),
})
const panel = sheet.object('Panel', {
  cover: types.number(1, {range: [0, 1], ...fine}),
  color: types.rgba({r: 0.84, g: 1, b: 0.16, a: 1}),
  flash: types.number(0, {range: [0, 1], ...fine}),
  from: types.stringLiteral('bottom', {
    bottom: 'Bottom',
    top: 'Top',
    left: 'Left',
    right: 'Right',
  }),
  inset: num(0, 0, 400, 'inset px'),
  radius: num(0, 0, 400, 'radius px'),
  gradient: num(0, 0, 1, 'gradient'),
  color2: colour('#ff2bd6', 1, 'gradient to'),
  angle: num(135, -180, 360, 'gradient angle °'),
  flashColor: colour('#ffffff'),
})
const background = sheet.object('Page / Background', {
  top: colour('#060607'),
  bottom: colour('#060607'),
  angle: num(180, -180, 360, 'angle °'),
  spot: types.compound({
    amount: num(0, 0, 1),
    color: colour('#3a1a8a'),
    x: num(50, 0, 100, 'x %'),
    y: num(50, 0, 100, 'y %'),
    size: num(60, 5, 150, 'size %'),
  }),
})
const {
  text: _t,
  color: _c,
  opacity: _o,
  ...creditStyle
} = textProps({
  text: '',
  color: '#000000',
  weight: 500,
  tracking: -0.02,
  leading: 1.2,
})
const credits = sheet.object('Credits', {
  text: types.string('Everything moves. Nothing is late.', {
    interpolate: typewriter,
  }),
  color: types.rgba({r: 0.16, g: 0, b: 0.84, a: 1}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
  ...creditStyle,
})
const {text: _ct, ...counterStyle} = textProps({
  text: '',
  color: '#2900d6',
  weight: 400,
  tracking: -0.025,
  leading: 1.2,
  font: 'mono',
})
const counter = sheet.object('Credits / Counter', {
  suffix: types.string('s'),
  decimals: num(2, 0, 4, 'decimals'),
  // Follows the credits' colour, which the sequence animates, until switched off.
  followCredits: types.boolean(true, {label: 'follow credits colour'}),
  ...counterStyle,
})

const holder = document.createElement('div')
holder.className = 'word'
frame.appendChild(holder)

const row = (className = '') => {
  const element = document.createElement('div')
  element.className = className
  holder.appendChild(element)
  return element
}
type Strip = {element: HTMLElement}
type Echo = {step: number; element: HTMLElement}
let strips: Strip[] = []
let echoes: Echo[] = []
let rows: HTMLElement[] = []
let text = ''
let count = 1

// Slices and copies are rows of the same word: rebuilt only when their number
// changes, and then given their letters again.
function build(sliceCount: number, echoCount: number) {
  holder.replaceChildren()
  const sides = [-1, 1].flatMap((side) =>
    Array.from({length: echoCount}, (_, i) => side * (echoCount - i)),
  )
  // Negative steps run outwards: -3, -2, -1, then 1, 2, 3.
  const steps = [
    ...sides.filter((step) => step < 0),
    ...sides.filter((step) => step > 0).reverse(),
  ]
  // The word is drawn once per slice, each copy clipped to its own strip.
  strips = Array.from({length: sliceCount}, (_, i) => {
    const element = row()
    const size = 100 / sliceCount
    // A hair of overlap, or the seams show.
    element.style.clipPath = `inset(${i * size - 0.15}% -300% ${
      100 - (i + 1) * size - 0.15
    }% -300%)`
    return {element}
  })
  echoes = steps.map((step) => ({step, element: row('echo')}))
  rows = [...strips, ...echoes].map(({element}) => element)
  text = ''
}
build(SLICES, ECHOES)

function layOut() {
  const w = word.value
  const {count: sliceCount, slip, frequency, phase} = slices.value
  const {count: echoCount, spread, squash, drift, gap, fade} = echo.value
  const [nSlices, nEchoes] = [Math.round(sliceCount), Math.round(echoCount)]
  if (nSlices !== strips.length || nEchoes * 2 !== echoes.length) {
    build(nSlices, nEchoes)
  }
  if (w.text !== text) {
    text = w.text
    const letters = Array.from(text || ' ')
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
  setVars(holder, {
    '--tracking': w.tracking,
    '--ink': w.color,
    '--echo-ink': echo.value.color,
  })
  const {style} = holder
  style.fontFamily = fonts[w.font]
  style.textTransform = w.caps ? 'uppercase' : ''
  style.opacity = w.opacity === 1 ? '' : String(w.opacity)
  style.filter = w.blur ? `blur(${w.blur}px)` : ''
  const stroke = w.hollow ? Math.max(w.outline, 2) : w.outline
  style.setProperty('-webkit-text-stroke', stroke ? `${stroke}px` : '')
  style.setProperty('-webkit-text-fill-color', w.hollow ? 'transparent' : '')
  const tilt = `rotate(${w.rotate}deg) skewX(${w.skew}deg)`

  strips.forEach(({element}, i) => {
    const offset = Math.sin((i / nSlices) * frequency * 6.283 + phase) * slip
    element.style.transform = `translate(-50%, ${w.y}px) translateX(${
      offset * 900 + w.x
    }px) ${tilt} scale(${w.scale})`
  })

  const {opacity} = echo.value
  for (const {step, element} of echoes) {
    const i = Math.abs(step)
    const side = Math.sign(step)
    // Each copy sits beyond the last one, shorter by `squash` every time.
    let edge = 82
    let height = 1
    let center = 0
    for (let n = 1; n <= i; n++) {
      height = squash ** n
      center = edge + gap + 79 * height
      edge = center + 79 * height
    }
    const top = w.y + side * center * spread
    element.style.transform = `translate(-50%, ${top}px) translateX(${
      side * i * drift * 260 + w.x
    }px) ${tilt} scale(${w.scale}, ${w.scale * (1 + (height - 1) * spread)})`
    element.style.visibility = spread > 0.002 ? '' : 'hidden'
    element.style.opacity = String(
      opacity * (1 - (fade * (i - 1)) / Math.max(nEchoes, 1)),
    )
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
background.onValuesChange((v) => {
  const {spot} = v
  const layers = [
    spot.amount > 0 &&
      `radial-gradient(circle at ${spot.x}% ${spot.y}%, color-mix(in oklab, ${
        spot.color
      } ${+(spot.amount * 100).toFixed(1)}%, transparent), transparent ${
        spot.size
      }%)`,
    `linear-gradient(${v.angle}deg, ${v.top}, ${v.bottom})`,
  ]
  shell.root.style.background = layers.filter(Boolean).join(', ')
})
panel.onValuesChange((v) => {
  const gap = `${+((1 - v.cover) * 100).toFixed(3)}%`
  const edges = {
    bottom: [gap, '0', '0', '0'],
    top: ['0', '0', gap, '0'],
    left: ['0', gap, '0', '0'],
    right: ['0', '0', '0', gap],
  }[v.from]
  setVars(shell.page, {
    '--cover': v.cover,
    '--panel':
      v.gradient > 0
        ? `linear-gradient(${v.angle}deg, ${v.color}, color-mix(in oklab, ${
            v.color
          }, ${v.color2} ${+(v.gradient * 100).toFixed(1)}%))`
        : v.color,
    '--flash': v.flash,
    '--flash-color': v.flashColor,
    '--panel-inset': `${v.inset}px`,
    '--clip': `inset(${edges.join(' ')} round ${v.radius}px)`,
  })
})
credits.onValuesChange((v) => {
  applyText($('.tagline'), {...v, opacity: 1})
  setVars($('.credits'), {
    '--credits': v.color,
    '--credits-opacity': v.opacity,
  })
})

addGrade(shell, sheet)

const {sequence} = sheet
let position = 0
const showCounter = () => {
  const v = counter.value
  applyText($('.counter'), {
    ...v,
    color: v.followCredits ? {toString: () => 'inherit'} : v.color,
    text: `${position.toFixed(Math.round(v.decimals))}${v.suffix}`,
  })
}
counter.onValuesChange(showCounter)
onChange(sequence.pointer.position, (next) => {
  position = next
  showCounter()
})
let rate = 1
void addPlayback(shell, sheet, {rate: () => rate}).then(({play}) => {
  shell.addAction('Half speed', (button) => {
    rate = rate === 1 ? 0.5 : 1
    button.setAttribute('aria-pressed', String(rate !== 1))
    play()
  })
})
