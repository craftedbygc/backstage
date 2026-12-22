import {getProject, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {css, lampMarkup} from './scene'

/**
 * `showPropsOf`: three lamps share one Bulb object. Selecting a lamp shows the
 * bulb's props under its own, and editing or sequencing them there changes the
 * Bulb, so every lamp follows.
 */
studio.initialize()

const shell = mountDemoShell({
  studio,
  title: 'Shared props',
  description:
    'Select any lamp. Its Details also show the <strong>Bulb</strong> that all three share, so changing the light from one changes the room.',
  css,
})

const sheet = getProject('Shared props demo').sheet('Room')

const bulb = sheet.object('Bulb', {
  color: types.rgba({r: 1, g: 0.8, b: 0.5, a: 1}),
  brightness: types.number(0.75, {range: [0, 1]}),
  spread: types.number(46, {range: [10, 90], label: 'spread'}),
})

const room = document.createElement('div')
room.className = 'room'
shell.frame.appendChild(room)

bulb.onValuesChange(({color, brightness, spread}) => {
  room.style.setProperty('--light', color.toString())
  room.style.setProperty('--brightness', String(brightness))
  room.style.setProperty('--spread', `${spread / 2}`)
})

const lamps = [
  {
    name: 'Hall',
    x: 200,
    cord: 70,
    shade: 1,
    color: {r: 0.91, g: 0.52, b: 0.44, a: 1},
  },
  {
    name: 'Table',
    x: 470,
    cord: 120,
    shade: 1.25,
    color: {r: 0.92, g: 0.87, b: 0.8, a: 1},
  },
  {
    name: 'Reading',
    x: 740,
    cord: 90,
    shade: 0.9,
    color: {r: 0.44, g: 0.76, b: 0.91, a: 1},
  },
]

lamps.forEach(({name, x, cord, shade, color}, i) => {
  const element = document.createElement('button')
  element.className = 'lamp'
  element.innerHTML = lampMarkup
  element.setAttribute('aria-label', `Select the ${name} lamp`)
  room.appendChild(element)

  const isLast = i === lamps.length - 1
  const lamp = sheet.object(
    `Lamps / ${name}`,
    {
      x: types.number(x, {range: [60, 880]}),
      cord: types.number(cord, {range: [20, 200]}),
      shade: types.number(shade, {range: [0.5, 2]}),
      sway: types.number(0, {range: [-30, 30]}),
      color: types.rgba(color),
    },
    // Linked when the object is made…
    isLast ? undefined : {showPropsOf: [bulb]},
  )
  // …or later, for objects you didn't create yourself.
  if (isLast) lamp.showPropsOf([bulb])

  lamp.onValuesChange((v) => {
    element.style.setProperty('--x', `${v.x}px`)
    element.style.setProperty('--cord', `${v.cord}px`)
    element.style.setProperty('--shade', String(v.shade))
    element.style.setProperty('--sway', `${v.sway}deg`)
    element.style.setProperty('--color', v.color.toString())
  })
  element.addEventListener('click', () => studio.setSelection([lamp]))
  studio.onSelectionChange((selection) => {
    element.toggleAttribute('data-selected', selection.includes(lamp))
  })
})
