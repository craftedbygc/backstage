import {getProject, types, val} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {prefersReducedMotion} from '../../kit/playback'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {css, markup} from './scene'
import state from './state.json'

/**
 * Sheet variants: the same objects laid out and timed twice, once for desktop
 * (the `default` variant) and once for `mobile`.
 *
 * With Studio open, the page previews the variant picked in the outline. The
 * site's own `setActiveSequenceVariant()` takes over when Studio is hidden.
 */
studio.initialize(demoStudio('Sheet variants', httpVersionsProvider))

const project = getProject('Sheet variants', {state})
const sheet = project.sheet('Landing')
sheet.declareSequenceVariants(['default', 'mobile'])

const editing =
  'Pick <strong>default</strong> or <strong>mobile</strong> under Landing in the outline: each has its own layout and its own timeline.'
const running =
  'Studio is hidden, so the page chooses with <code>setActiveSequenceVariant()</code>, as your site would at a breakpoint.'

const shell = mountDemoShell({
  studio,
  title: 'Sheet variants',
  description: editing,
  backdrop: '<div class="wash"></div>',
  markup,
  css,
})
const $ = (selector: string) =>
  shell.stage.querySelector<HTMLElement>(selector)!
const screen = $('.screen')

const fine = {nudgeMultiplier: 0.01}
const percent = (value: number) => types.number(value, {range: [-50, 150]})

/**
 * Everything on the page is an object, and all of them are shared by the two
 * variants: a variant only overrides the values it sets, so a prop added here
 * reads the same on desktop and mobile until a variant says otherwise.
 */
const lamp = sheet.object('Lamp', {
  x: percent(70),
  y: percent(50),
  size: types.number(82, {range: [10, 200]}),
  turn: types.number(-22, {range: [-180, 180]}),
  tilt: types.number(4, {range: [-90, 90]}),
  power: types.number(1, {range: [0, 1], ...fine}),
  warmth: types.number(3000, {range: [1800, 9000], label: 'kelvin'}),
  stretch: num(1, 0.3, 2.5, 'width ×'),
  roundness: num(50, 0, 50, 'roundness %'),
  thickness: num(14.4, 2, 60, 'ring width %'),
})
const metal = sheet.object('Lamp / Metal', {
  base: colour('#55504c'),
  dark: colour('#1b1918'),
  mid: colour('#6d6762'),
  deep: colour('#211f1d'),
  bright: colour('#827b75'),
  edge: colour('#252220'),
  turn: num(210, 0, 360, 'sheen angle °'),
})
const light = sheet.object('Lamp / Light', {
  tintAmount: num(0, 0, 1, 'tint amount'),
  tint: colour('#ff4a1c', 1, 'tint colour'),
  diffuser: num(1, 0, 4, 'diffuser ×'),
  bloom: num(1, 0, 2),
  glow: num(1, 0, 2, 'glow strength'),
  glowSize: num(1, 0.2, 3, 'glow size ×'),
  wash: types.compound({
    amount: num(1, 0, 2, 'strength ×'),
    size: num(1, 0.2, 3, 'size ×'),
    x: num(50, -50, 150, 'x %'),
    y: num(36, -50, 150, 'y %'),
  }),
  breathe: num(0, 0, 1),
  breatheSpeed: num(0.4, 0.05, 3, 'breaths/s'),
})
const stand = sheet.object('Lamp / Stand', {
  stemLength: num(0, 0, 70, 'stem length'),
  stemWidth: num(1.2, 0.2, 8, 'stem width'),
  stem: colour('#2a2624'),
  baseWidth: num(0, 0, 60, 'base width'),
  baseHeight: num(1.6, 0.2, 12, 'base height'),
  base: colour('#2a2624'),
})

const words = (design: {weight: number; tracking: number; leading: number}) => {
  const {text, color, x, y, opacity, ...style} = textProps({
    text: '',
    color: '#000000',
    ...design,
  })
  void [text, color, x, y, opacity]
  return style
}
const {size: _headingSize, ...headingStyle} = words({
  weight: 500,
  tracking: -0.055,
  leading: 0.94,
})
const heading = sheet.object('Heading', {
  text: types.string('Daylight,\nindoors.'),
  x: percent(2.5),
  y: percent(26),
  size: types.number(19, {range: [4, 40]}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
  color: colour('#f8f1ea'),
  ...headingStyle,
})
const copy = sheet.object('Copy', {
  x: percent(2.7),
  y: percent(66),
  opacity: types.number(1, {range: [0, 1], ...fine}),
  text: types.string(
    'A ring of 312 LEDs that follows the sun from breakfast to bed.',
  ),
  color: colour('#f8f1ea', 0.72),
  measure: num(30, 8, 80, 'width ch'),
  ...words({weight: 400, tracking: 0, leading: 1.35}),
})
const button = sheet.object('Button', {
  x: percent(2.5),
  y: percent(84),
  opacity: types.number(1, {range: [0, 1], ...fine}),
  text: types.string('Order, £320'),
  color: colour('#14100d', 1, 'ink'),
  fill: colour('#f8f1ea'),
  radius: num(99, 0, 99),
  padding: num(1, 0, 3, 'padding ×'),
  ...words({weight: 500, tracking: 0, leading: 1.1}),
})
const nav = sheet.object('Page / Navigation', {
  logo: types.string('Halo'),
  links: types.string('Light, Design, Buy', {
    label: 'links (comma separated)',
  }),
  ink: colour('#f8f1ea'),
  linkColor: colour('#f8f1ea', 0.7),
  logoSize: num(1, 0.4, 3, 'logo size ×'),
  logoWeight: types.number(600, {range: [100, 900]}),
  padding: num(1, 0, 3, 'padding ×'),
  opacity: num(1, 0, 1),
})
const background = sheet.object('Page / Background', {
  top: colour('#060505'),
  bottom: colour('#060505'),
  angle: num(180, -180, 360, 'angle °'),
})
const phone = sheet.object('Page / Phone', {
  screen: colour('#0b0908'),
  bezel: colour('#131110'),
  radius: num(30, 0, 80),
})
addGrade(shell, sheet)

/** The colour of a lamp at a temperature, by Tanner Helland's fit. */
function kelvin(temperature: number): string {
  const t = temperature / 100
  const channel = (value: number) =>
    Math.round(Math.min(Math.max(value, 0), 255))
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.133
  const green =
    t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04
  return `rgb(${channel(red)} ${channel(green)} ${channel(blue)})`
}

const place = (
  element: HTMLElement,
  v: {x: number; y: number; opacity: number},
) => {
  element.style.left = `${v.x}%`
  element.style.top = `${v.y}%`
  element.style.opacity = String(v.opacity)
}

/** Sets a text element's words and type, then its place. */
const typeset = (
  element: HTMLElement,
  v: Parameters<typeof place>[1] &
    Omit<Parameters<typeof applyText>[1], 'x' | 'y' | 'opacity'>,
) => {
  applyText(element, {...v, x: 0, y: 0, opacity: 1})
  place(element, v)
}

// The second argument names the variant the values came from.
let power = 1
let lampColour = kelvin(3000)
const setPower = (breath = 0) =>
  shell.root.style.setProperty('--power', String(power * (1 - breath)))
lamp.onValuesChange((v, {variant}) => {
  screen.dataset.variant = variant
  const {style} = shell.root
  style.setProperty('--rx', String(v.x))
  style.setProperty('--ry', String(v.y))
  style.setProperty('--ring', String(v.size))
  style.setProperty('--turn', String(v.turn))
  style.setProperty('--tilt', String(v.tilt))
  power = v.power
  setPower()
  const color = kelvin(v.warmth)
  lampColour = color
  setLampColour()
  setVars(shell.root, {
    '--stretch': v.stretch,
    '--round': v.roundness,
    '--thick': v.thickness,
  })
  $('.ring').classList.toggle('boxy', v.roundness < 50)
  $('.size').textContent = variant
})
function setLampColour() {
  const {tint, tintAmount} = light.value
  shell.root.style.setProperty(
    '--lamp',
    tintAmount > 0
      ? `color-mix(in oklab, ${lampColour}, ${tint} ${+(
          tintAmount * 100
        ).toFixed(1)}%)`
      : lampColour,
  )
}
metal.onValuesChange((v) =>
  setVars(shell.root, {
    '--metal-base': v.base,
    '--metal-dark': v.dark,
    '--metal-mid': v.mid,
    '--metal-deep': v.deep,
    '--metal-bright': v.bright,
    '--metal-edge': v.edge,
    '--metal-turn': v.turn,
  }),
)
let breathing = 0
const breathe = (time: number) => {
  const {breathe: amount, breatheSpeed} = light.value
  setPower(
    amount * (0.5 - 0.5 * Math.cos((time / 1000) * breatheSpeed * Math.PI * 2)),
  )
  breathing = requestAnimationFrame(breathe)
}
light.onValuesChange((v) => {
  setLampColour()
  setVars(shell.root, {
    '--edge': v.diffuser,
    '--bloom': v.bloom,
    '--glow': v.glow,
    '--glow-size': v.glowSize,
    '--wash': v.wash.amount,
    '--wash-size': v.wash.size,
    '--wash-x': `${v.wash.x}%`,
    '--wash-y': `${v.wash.y}%`,
  })
  // Idle motion runs only while it is asked for.
  cancelAnimationFrame(breathing)
  if (v.breathe > 0 && !prefersReducedMotion)
    breathing = requestAnimationFrame(breathe)
  else setPower()
})
stand.onValuesChange((v) =>
  setVars(shell.root, {
    '--stem-length': v.stemLength,
    '--stem-width': v.stemWidth,
    '--stem': v.stem,
    '--base-width': v.baseWidth,
    '--base-height': v.baseHeight,
    '--base': v.base,
  }),
)
heading.onValuesChange((v) => {
  const element = $('.heading')
  typeset(element, {...v, size: 1})
  element.style.fontSize = `${v.size}cqh`
})
copy.onValuesChange((v) => {
  const element = $('.copy')
  typeset(element, v)
  element.style.setProperty('--measure', `${v.measure}ch`)
})
button.onValuesChange((v) => {
  const element = $('.cta')
  typeset(element, v)
  setVars(element, {
    '--fill': v.fill,
    '--radius': `${v.radius}px`,
    '--pad': v.padding,
  })
})
nav.onValuesChange((v) => {
  const element = $('nav')
  $('nav b').textContent = v.logo
  $('.links').replaceChildren(
    ...v.links.split(',').map((name) => {
      const link = document.createElement('span')
      link.textContent = name.trim()
      return link
    }),
  )
  element.style.opacity = v.opacity === 1 ? '' : String(v.opacity)
  setVars(element, {
    '--nav-ink': v.ink,
    '--link': v.linkColor,
    '--logo': v.logoSize,
    '--logo-weight': v.logoWeight,
    '--nav-pad': v.padding,
  })
})
background.onValuesChange((v) => {
  shell.root.style.background = `linear-gradient(${v.angle}deg, ${v.top}, ${v.bottom})`
})
phone.onValuesChange((v) =>
  setVars(screen, {
    '--phone': v.screen,
    '--bezel': v.bezel,
    '--phone-radius': `${v.radius}px`,
  }),
)

const play = () => {
  sheet.sequence.position = 0
  void sheet.sequence.play()
}
/** With reduced motion only the Play button moves anything. */
const show = () => {
  if (prefersReducedMotion) {
    const {sequence} = sheet
    sequence.position = val(sequence.pointer.length)
  } else play()
}

void project.ready.then(() => {
  shell.addAction('Play', play, {primary: true})
  type Variant = 'default' | 'mobile'
  const choose = (variant: Variant) => {
    sheet.setActiveSequenceVariant(variant)
    for (const [name, element] of Object.entries(runtimeButtons)) {
      element.setAttribute('aria-pressed', String(name === variant))
    }
    show()
  }
  const runtimeButtons: Record<Variant, HTMLButtonElement> = {
    default: shell.addAction('Desktop', () => choose('default')),
    mobile: shell.addAction('Mobile', () => choose('mobile')),
  }
  Object.values(runtimeButtons).forEach((b) => (b.hidden = true))
  // What a site would do: the page's own shape picks the variant.
  const portrait = matchMedia('(max-aspect-ratio: 1)')
  const chooseForPage = () => {
    if (studio.ui.isHidden) choose(portrait.matches ? 'mobile' : 'default')
  }
  portrait.addEventListener('change', chooseForPage)

  let wasHidden: boolean | undefined
  setInterval(() => {
    const {isHidden} = studio.ui
    if (isHidden === wasHidden) return
    wasHidden = isHidden
    shell.setDescription(isHidden ? running : editing)
    Object.values(runtimeButtons).forEach((b) => (b.hidden = !isHidden))
    chooseForPage()
  }, 200)

  show()
})
