import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {css, FRAME, page, PORTRAIT} from './scene'
import state from './state.json'

/**
 * The specs section of a product page, with no canvas: every tile is an object
 * whose props become CSS variables, so numbers, bars and rings all run off one
 * timeline.
 */
studio.initialize(demoStudio('Feature grid', httpVersionsProvider))

const project = getProject('Feature grid', {state})
const sheet = project.sheet('Specs')

const shell = mountDemoShell({
  studio,
  title: 'Feature grid',
  description:
    'Click a tile and change its <strong>value</strong>, or drag its bar in the sequencer to make it arrive sooner.',
  css,
  breakout: 0,
})
const frame = shell.addFrame(FRAME.width, FRAME.height, {portrait: PORTRAIT})
frame.element.innerHTML = page

const fine = {nudgeMultiplier: 0.01}
const amount = (value: number) => types.number(value, {range: [0, 1], ...fine})
const ice = types.rgba({r: 0.18, g: 0.58, b: 1, a: 1})

type TileValues = {value: number; fill: number}

/** The part of each tile that CSS variables can't draw. */
const extras: Record<string, (tile: HTMLElement, v: TileValues) => void> = {
  Cores(tile, {value}) {
    tile.querySelectorAll('.cores i').forEach((core, i) => {
      core.toggleAttribute('data-on', i < Math.round(value))
    })
  },
  Speed(tile, {value}) {
    tile.style.setProperty('--times', String(Math.max(value, 1)))
  },
  Noise(tile, {value, fill}) {
    // The fan noise of the old chip, dying away.
    const points = Array.from({length: 101}, (_, i) => {
      const wave = Math.sin(i * 0.9 + fill * 30) * Math.sin(i * 0.23 + fill * 9)
      const fade = Math.sin((i / 100) * Math.PI)
      return `${i * 3},${(30 + wave * fade * value * 0.7).toFixed(1)}`
    })
    tile.querySelector('path')!.setAttribute('d', `M${points.join('L')}`)
  },
}

const tiles = [
  {
    name: 'Cores',
    value: 24,
    max: 24,
    text: 'Sixteen for speed, eight for idling.',
  },
  {
    name: 'Speed',
    value: 3.1,
    max: 10,
    decimals: 1,
    text: 'Exporting an hour of 8K film.',
  },
  {
    name: 'Battery',
    value: 31,
    max: 60,
    fill: 0.86,
    text: 'Of video, on one charge.',
  },
  {
    name: 'Bandwidth',
    value: 546,
    max: 999,
    fill: 0.8,
    text: 'Unified memory, up to 128 GB.',
  },
  {name: 'Noise', value: 0, max: 40, text: 'There is no fan to hear.'},
]

for (const {name, value, max, decimals = 0, fill = 1, text} of tiles) {
  const tile = frame.element.querySelector<HTMLElement>(
    `[data-tile='${name}']`,
  )!
  const object = sheet.object(`Tiles / ${name}`, {
    in: amount(1),
    value: types.number(value, {range: [0, max]}),
    fill: amount(fill),
    text: types.string(text),
    accent: ice,
  })
  object.onValuesChange((v) => {
    tile.style.setProperty('--in', String(v.in))
    tile.style.setProperty('--fill', String(v.fill))
    tile.style.setProperty('--accent', v.accent.toString())
    tile.querySelector('[data-value]')!.textContent = v.value.toFixed(decimals)
    tile.querySelector('small')!.textContent = v.text
    extras[name]?.(tile, v)
  })
  tile.addEventListener('click', () => studio.setSelection([object]))
}
frame.element
  .querySelectorAll<HTMLElement>('.lanes i')
  .forEach((lane, i) => lane.style.setProperty('--lane', `${i * -26}px`))

const chip = sheet.object('Chip', {
  in: amount(1),
  name: types.string('G2'),
  text: types.string('Glacier G2. Our fastest chip runs coolest.'),
  power: amount(1),
  glow: types.rgba({r: 0.16, g: 0.6, b: 1, a: 1}),
  sweep: types.number(130, {range: [0, 360]}),
  tilt: types.number(0, {range: [-90, 90]}),
  turn: types.number(0, {range: [-90, 90]}),
})
const chipTile = frame.element.querySelector<HTMLElement>('.chip')!
chip.onValuesChange((v) => {
  chipTile.style.setProperty('--in', String(v.in))
  chipTile.style.setProperty('--power', String(v.power))
  chipTile.style.setProperty('--glow', v.glow.toString())
  chipTile.style.setProperty('--sweep', String(v.sweep))
  chipTile.style.setProperty('--tilt', String(v.tilt))
  chipTile.style.setProperty('--turn', String(v.turn))
  chipTile.querySelector('strong')!.textContent = v.name
  chipTile.querySelector('small')!.textContent = v.text
})
chipTile.addEventListener('click', () => studio.setSelection([chip]))

void addPlayback(shell, sheet, {still: 7})
