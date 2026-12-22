import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {backdrop, css, perforate, speakerMarkup, speakers} from './scene'
import state from './state.json'

/**
 * `showPropsOf`: three speakers share one Finish object. Selecting a speaker
 * shows the finish under its own props, and editing or sequencing it there
 * changes the Finish, so the whole range follows.
 */
studio.initialize(demoStudio('Shared props', httpVersionsProvider))

const shell = mountDemoShell({
  studio,
  title: 'Shared props',
  description:
    'Select any speaker. Its Details also show the <strong>Finish</strong> that all three share, so repainting one repaints the range.',
  backdrop,
  breakout: 0,
  markup:
    '<div class="site"><h2>Tone</h2><p>Three sizes. One finish, room to match.</p></div>',
  css,
})
const {element: frame} = shell.addFrame(1040, 430)

const project = getProject('Shared props', {state})
const sheet = project.sheet('Range')

const fine = {nudgeMultiplier: 0.01}
const finish = sheet.object('Finish', {
  color: types.rgba({r: 0.95, g: 0.33, b: 0.12, a: 1}),
  gloss: types.number(0.4, {range: [0, 1], ...fine}),
  light: types.number(-0.35, {range: [-1, 1], ...fine}),
})

finish.onValuesChange(({color, gloss, light}) => {
  shell.root.style.setProperty('--finish', color.toString())
  shell.root.style.setProperty('--gloss', String(gloss))
  shell.root.style.setProperty('--light', String(light))
})

speakers.forEach(({name, price, x, width, height}, i) => {
  const element = document.createElement('button')
  element.className = 'speaker'
  element.innerHTML = speakerMarkup
  element.setAttribute('aria-label', `Select ${name}`)
  element.style.setProperty('--w', `${width}px`)
  element.style.setProperty('--h', `${height}px`)
  const grille = Math.round((height - width * 0.11) * 0.87)
  element.style.setProperty('--holes', perforate(width, grille, 1.25))
  element.style.setProperty('--wide-holes', perforate(width, grille, 1.95))
  const tag = document.createElement('div')
  tag.className = 'tag'
  tag.innerHTML = `${name}<span>${price}</span>`
  frame.append(element, tag)

  const isLast = i === speakers.length - 1
  const speaker = sheet.object(
    `Speakers / ${name}`,
    {
      x: types.number(x, {range: [-500, 500]}),
      lift: types.number(0, {range: [0, 120]}),
      scale: types.number(1, {range: [0.5, 1.5], ...fine}),
      volume: types.number(0.25, {range: [0, 1], ...fine}),
    },
    // Linked when the object is made…
    isLast ? undefined : {showPropsOf: [finish]},
  )
  // …or later, for objects you didn't create yourself.
  if (isLast) speaker.showPropsOf([finish])

  speaker.onValuesChange((v) => {
    for (const node of [element, tag]) {
      node.style.setProperty('--x', `${v.x}px`)
    }
    element.style.setProperty('--lift', String(v.lift))
    element.style.setProperty('--scale', String(v.scale))
    element.style.setProperty('--volume', String(v.volume))
  })
  element.addEventListener('click', () => studio.setSelection([speaker]))
  studio.onSelectionChange((selection) => {
    element.toggleAttribute('data-selected', selection.includes(speaker))
  })
})

// The floor starts where the speakers stand, wherever the frame ends up.
new ResizeObserver(() => {
  const {y, height} = shell.freeArea()
  const horizon = ((y + height * 0.62) / shell.root.clientHeight) * 100
  shell.root.style.setProperty('--horizon', `${horizon}%`)
}).observe(frame.parentElement!)

void addPlayback(shell, sheet, {loop: true})
