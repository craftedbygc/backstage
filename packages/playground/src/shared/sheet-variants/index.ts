import {getProject, types, val} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {prefersReducedMotion} from '../../kit/playback'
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

const lamp = sheet.object('Lamp', {
  x: percent(70),
  y: percent(50),
  size: types.number(82, {range: [10, 200]}),
  turn: types.number(-22, {range: [-180, 180]}),
  tilt: types.number(4, {range: [-90, 90]}),
  power: types.number(1, {range: [0, 1], ...fine}),
  warmth: types.number(3000, {range: [1800, 9000], label: 'kelvin'}),
})
const heading = sheet.object('Heading', {
  text: types.string('Daylight,\nindoors.'),
  x: percent(2.5),
  y: percent(26),
  size: types.number(19, {range: [4, 40]}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})
const copy = sheet.object('Copy', {
  x: percent(2.7),
  y: percent(66),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})
const button = sheet.object('Button', {
  x: percent(2.5),
  y: percent(84),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})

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

// The second argument names the variant the values came from.
lamp.onValuesChange((v, {variant}) => {
  screen.dataset.variant = variant
  const {style} = shell.root
  style.setProperty('--rx', String(v.x))
  style.setProperty('--ry', String(v.y))
  style.setProperty('--ring', String(v.size))
  style.setProperty('--turn', String(v.turn))
  style.setProperty('--tilt', String(v.tilt))
  style.setProperty('--power', String(v.power))
  style.setProperty('--lamp', kelvin(v.warmth))
  $('.size').textContent = variant
})
heading.onValuesChange((v) => {
  const element = $('.heading')
  element.textContent = v.text
  element.style.fontSize = `${v.size}cqh`
  place(element, v)
})
copy.onValuesChange((v) => place($('.copy'), v))
button.onValuesChange((v) => place($('.cta'), v))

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
