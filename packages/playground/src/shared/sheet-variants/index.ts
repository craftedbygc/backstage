import {getProject, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup} from './scene'
import state from './state.json'

/**
 * Sheet variants: the same three objects laid out and timed twice, once for
 * desktop (the `default` variant) and once for `mobile`.
 *
 * With Studio open, the page previews the variant picked in the outline. The
 * site's own `setActiveSequenceVariant()` takes over when Studio is hidden.
 */
studio.initialize()

const project = getProject('Sheet variants demo', {state})
const sheet = project.sheet('Landing')
sheet.declareSequenceVariants(['default', 'mobile'])

const editing =
  'Pick <strong>default</strong> or <strong>mobile</strong> under Landing in the outline: each has its own positions and its own timeline.'
const running =
  'Studio is hidden, so the page chooses with <code>setActiveSequenceVariant()</code>, as your site would at a breakpoint.'

const shell = mountDemoShell({
  studio,
  title: 'Sheet variants',
  description: editing,
  frame: {width: 940, height: 390},
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!
const screen = $('.screen')

const record = sheet.object('Record', {
  x: types.number(300, {range: [-300, 700]}),
  y: types.number(-30, {range: [-200, 400]}),
  size: types.number(400, {range: [80, 500]}),
  spin: types.number(0, {range: [-360, 360]}),
})
const heading = sheet.object('Heading', {
  x: types.number(36, {range: [0, 400]}),
  y: types.number(96, {range: [0, 340]}),
  size: types.number(58, {range: [16, 90]}),
  opacity: types.number(1, {range: [0, 1]}),
})
const button = sheet.object('Button', {
  x: types.number(36, {range: [0, 400]}),
  y: types.number(240, {range: [0, 340]}),
  opacity: types.number(1, {range: [0, 1]}),
})

const move = (element: HTMLElement, v: {x: number; y: number}) => {
  element.style.transform = `translate(${v.x}px, ${v.y}px)`
}

// The second argument names the variant the values came from.
record.onValuesChange((v, {variant}) => {
  screen.dataset.variant = variant
  $('.size').textContent = variant === 'mobile' ? '200 px' : '640 px'
  const element = $('.record')
  move(element, v)
  element.style.width = element.style.height = `${v.size}px`
  element.style.setProperty('--spin', `${v.spin}deg`)
})
heading.onValuesChange((v) => {
  const element = $('.heading')
  move(element, v)
  element.style.fontSize = `${v.size}px`
  element.style.opacity = String(v.opacity)
})
button.onValuesChange((v) => {
  const element = $('.cta')
  move(element, v)
  element.style.opacity = String(v.opacity)
})

const play = () => {
  sheet.sequence.position = 0
  void sheet.sequence.play()
}

void project.ready.then(() => {
  const runtimeButtons = (
    [
      ['Desktop', 'default'],
      ['Mobile', 'mobile'],
    ] as const
  ).map(([label, variant]) => {
    const element = shell.addAction(label, () => {
      sheet.setActiveSequenceVariant(variant)
      runtimeButtons.forEach((b) => b.setAttribute('aria-pressed', 'false'))
      element.setAttribute('aria-pressed', 'true')
      play()
    })
    element.hidden = true
    return element
  })

  shell.addAction('Hide Studio', (toggle) => {
    const hide = !studio.ui.isHidden
    if (hide) studio.ui.hide()
    else studio.ui.restore()
    toggle.textContent = hide ? 'Show Studio' : 'Hide Studio'
    shell.setDescription(hide ? running : editing)
    runtimeButtons.forEach((b) => (b.hidden = !hide))
    if (hide) play()
  })
})
