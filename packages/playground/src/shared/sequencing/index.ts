import {getProject, onChange, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup} from './scene'
import state from './state.json'

/**
 * A keyframed sequence loaded from `state.json`, the way a shipped page would
 * load it, and played with `sheet.sequence.play()`.
 */
studio.initialize()

const project = getProject('Sequencing demo', {state})
const sheet = project.sheet('Opening')

const shell = mountDemoShell({
  studio,
  title: 'Sequencing',
  description:
    'Press Play or hit space, then drag keyframes in the sequencer. The page plays the same sequence with <code>sheet.sequence.play()</code>.',
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!

// A string prop tweens however you like: this one types itself out.
const typewriter = (from: string, to: string, progress: number) =>
  to.startsWith(from)
    ? to.slice(
        0,
        Math.round(from.length + (to.length - from.length) * progress),
      )
    : from

const curtains = sheet.object('Curtains', {
  open: types.number(0, {range: [0, 1]}),
  color: types.rgba({r: 0.75, g: 0.3, b: 0.24, a: 1}),
})
const moon = sheet.object('Set / Moon', {
  y: types.number(0, {range: [-100, 200]}),
  size: types.number(1, {range: [0.2, 2]}),
  glow: types.number(1, {range: [0, 1]}),
})
const hills = sheet.object('Set / Hills', {
  rise: types.number(1, {range: [0, 1]}),
})
const spotlight = sheet.object('Spotlight', {
  angle: types.number(0, {range: [-60, 60]}),
  intensity: types.number(1, {range: [0, 1]}),
})
const title = sheet.object('Titles / Title', {
  reveal: types.number(1, {range: [0, 1]}),
  tracking: types.number(0.06, {range: [0, 0.5], nudgeMultiplier: 0.01}),
})
const tagline = sheet.object('Titles / Tagline', {
  text: types.string('Animate it in the browser', {interpolate: typewriter}),
  opacity: types.number(1, {range: [0, 1]}),
})

const scene = $('.set')
const vars = (values: Record<string, string | number>) => {
  for (const [name, value] of Object.entries(values)) {
    scene.style.setProperty(`--${name}`, String(value))
  }
}

curtains.onValuesChange((v) => vars({open: v.open, curtain: String(v.color)}))
moon.onValuesChange((v) =>
  vars({'moon-y': `${v.y}px`, 'moon-size': v.size, glow: v.glow}),
)
hills.onValuesChange((v) => vars({rise: v.rise}))
spotlight.onValuesChange((v) =>
  vars({angle: `${v.angle}deg`, light: v.intensity}),
)
const letters = Array.from(scene.querySelectorAll<HTMLElement>('.title span'))
title.onValuesChange(({reveal, tracking}) => {
  vars({tracking: `${tracking}em`})
  // One prop drives all nine letters, each a little behind the last.
  letters.forEach((letter, i) => {
    const t = Math.min(
      Math.max(reveal * 2.2 - (i / letters.length) * 1.2, 0),
      1,
    )
    const eased = 1 - (1 - t) ** 3
    letter.style.opacity = String(eased)
    letter.style.transform = `translateY(${(1 - eased) * 60}px) rotate(${
      (1 - eased) * 14
    }deg)`
  })
})
tagline.onValuesChange((v) => {
  $('.tagline').textContent = v.text
  vars({'tagline-opacity': v.opacity})
})

const {sequence} = sheet

const play = (range: [from: number, to: number], iterationCount = 1) => {
  sequence.pause()
  sequence.position = range[0]
  void sequence.play({range, iterationCount, rate})
}

let rate = 1
void project.ready.then(() => {
  const playButton = shell.addAction(
    'Play',
    () =>
      sequence.position > 0 && isPlaying ? sequence.pause() : play([0, 6]),
    {primary: true},
  )
  let isPlaying = false
  onChange(sequence.pointer.playing, (playing) => {
    isPlaying = playing
    playButton.textContent = playing ? 'Pause' : 'Play'
  })
  shell.addAction('Loop titles', () => play([1.8, 4.6], Infinity))
  shell.addAction('Speed 1×', (button) => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 2 : 1
    button.textContent = `Speed ${rate}×`
    if (isPlaying) play([0, 6])
  })
  play([0, 6])
})
