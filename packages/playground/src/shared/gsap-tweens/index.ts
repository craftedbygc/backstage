import gsap from 'gsap'
import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
  types,
} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  bindGsapTickerToRafDriver,
  configureBackstageGsap,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'
import {mountDemoShell} from '../../kit/demoShell'
import {num} from '../../kit/props'
import {demoStudio} from '../../kit/demoStudio'
import {addPlayback} from '../../kit/playback'
import {addProps} from './props'
import {css, markup, PHONE} from './scene'
import state from './state.json'

/**
 * GSAP tweens and timelines as clips on a Backstage timeline.
 *
 * Each animation is an ordinary paused GSAP tween or timeline, registered with
 * `registerGsapAnimation()`. `state.json` places them. The camera, the album
 * cover and the lock screen use Backstage keyframes on the same timeline.
 */
const rafDriver = createRafDriver({name: 'gsap-tweens'})
setCoreRafDriver(rafDriver)
// GSAP owns the clock, so its tweens and Backstage's keyframes stay in step.
bindGsapTickerToRafDriver(rafDriver, gsap)
configureBackstageGsap({
  namespace: 'GSAP',
  outlineNamespace: {defaultCollapsed: false},
})

const PROJECT_ID = 'GSAP tweens'
studio.initialize({
  ...demoStudio(PROJECT_ID, httpVersionsProvider),
  rafDriver,
})

const project = getProject(PROJECT_ID, {state})
const sheet = project.sheet('Island', {gsap: true})

const shell = mountDemoShell({
  studio,
  title: 'GSAP tweens',
  description:
    'Every spring is a GSAP tween. Move or stretch the clips to retime them, or unfold <strong>Shape</strong> to edit its steps. The camera uses Backstage keyframes.',
  css,
  breakout: 0.25,
})
const {element: frame} = shell.addFrame(PHONE.width, PHONE.height)
frame.innerHTML = markup
const $ = (selector: string) => frame.querySelector<HTMLElement>(selector)!
const bars = frame.querySelectorAll('.bars i')

const PILL = {width: 320, height: 104, borderRadius: 52}
gsap.set('.body', {...PILL, xPercent: -50})
gsap.set('.bubble', {xPercent: -50})
gsap.set('.face', {autoAlpha: 0})

const SPRING = 'elastic.out(1, 0.7)'

/** What a state shows pops out of the black, then sinks back into it. */
const face = (selector: string, hold: number) => () =>
  gsap
    .timeline({paused: true})
    .fromTo(
      selector,
      {autoAlpha: 0, scale: 0.55, filter: 'blur(18px)'},
      {
        id: 'In',
        autoAlpha: 1,
        scale: 1,
        filter: 'blur(0px)',
        duration: 0.7,
        ease: 'back.out(1.5)',
      },
    )
    .to(
      selector,
      {
        id: 'Out',
        autoAlpha: 0,
        scale: 0.7,
        filter: 'blur(14px)',
        duration: 0.22,
        ease: 'power2.in',
      },
      hold,
    )

/**
 * One timeline owns the island's outline, so its steps can't fight over it.
 * Unfold the clip to see them.
 */
const buildShape = () =>
  gsap
    .timeline({paused: true})
    .to('.body', {
      id: 'Open',
      width: 1000,
      height: 356,
      borderRadius: 86,
      duration: 1.2,
      ease: SPRING,
    })
    .to(
      '.body',
      {
        id: 'Ride',
        width: 960,
        height: 196,
        borderRadius: 98,
        duration: 1.1,
        ease: SPRING,
      },
      3.3,
    )
    .to('.body', {id: 'Close', ...PILL, duration: 1, ease: SPRING}, 6)
    .to(
      '.body',
      {id: 'Lean left', x: -80, duration: 0.9, ease: 'elastic.out(1, 0.6)'},
      6.45,
    )
    .to(
      '.bubble',
      {id: 'Split off', x: 190, duration: 1, ease: 'elastic.out(1, 0.55)'},
      6.45,
    )
    .to(
      ['.body', '.bubble'],
      {id: 'Merge', x: 0, duration: 0.7, ease: 'back.inOut(1.6)'},
      8.6,
    )
    // The camera only shows in the plain pill.
    .to('.lens', {id: 'Lens off', autoAlpha: 0, duration: 0.15}, 0)
    .to('.lens', {id: 'Lens on', autoAlpha: 1, duration: 0.3}, 9)

const buildEqualiser = () =>
  gsap
    .timeline({paused: true})
    .fromTo(
      bars,
      {scaleY: 0.125},
      {
        id: 'Rise',
        scaleY: (i: number) => 0.4 + 0.6 * Math.abs(Math.sin(i * 1.3 + 0.6)),
        duration: 0.5,
        stagger: 0.03,
        ease: 'back.out(2.4)',
      },
    )
    .to(bars, {
      id: 'Verse',
      scaleY: (i: number) => 0.2 + 0.75 * Math.abs(Math.cos(i * 2.1)),
      duration: 0.35,
      stagger: {each: 0.02, from: 'center'},
      ease: 'sine.inOut',
    })
    .to(bars, {
      id: 'Drop',
      scaleY: (i: number) => 0.3 + 0.7 * Math.abs(Math.sin(i * 2.7 + 1)),
      duration: 0.4,
      stagger: {each: 0.025, from: 'edges'},
      ease: 'back.out(3)',
    })
    .to(bars, {id: 'Settle', scaleY: 0.125, duration: 0.5, stagger: 0.02})

const buildDrive = () =>
  gsap
    .timeline({paused: true, defaults: {duration: 1.9, ease: 'power2.inOut'}})
    .fromTo('.car', {x: 0}, {id: 'Car', x: 312}, 0)
    .fromTo('.done', {scaleX: 0.05}, {id: 'Road', scaleX: 0.92}, 0)
    .fromTo(
      '.minutes b',
      {innerText: 4},
      {id: 'Minutes', innerText: 1, snap: {innerText: 1}},
      0,
    )

void project.ready.then(() => {
  const timelines: Array<[label: string, build: () => gsap.core.Timeline]> = [
    ['Shape', buildShape],
    ['Now playing', face('.music', 2.95)],
    ['Equaliser', buildEqualiser],
    ['Ride', face('.ride', 2.5)],
    ['Drive', buildDrive],
    ['Timer', face('.timer', 1.6)],
    ['Transfer', face('.transfer', 1.45)],
  ]
  for (const [label, build] of timelines) {
    registerGsapAnimation(build(), sheet, {
      label,
      // Used when a child's new timing can't be applied to the timeline as is.
      onRebuildTimeline: build,
    })
  }

  // Single tweens are clips without steps.
  registerGsapAnimation(
    gsap.fromTo(
      '.scrub > i > i',
      {scaleX: 0.3},
      {scaleX: 0.42, duration: 2.6, ease: 'none', paused: true},
    ),
    sheet,
    {label: 'Song progress'},
  )
  registerGsapAnimation(
    gsap.fromTo(
      '.ring',
      {strokeDashoffset: (i: number) => (i ? 1 : 0.1)},
      {
        strokeDashoffset: (i: number) => (i ? 0.12 : 0.45),
        duration: 1.8,
        ease: 'power1.inOut',
        paused: true,
      },
    ),
    sheet,
    {label: 'Rings'},
  )

  const fine = {nudgeMultiplier: 0.01}
  const camera = sheet.object('Camera', {
    zoom: types.number(1, {range: [0.4, 2], ...fine}),
    tilt: types.number(0, {range: [-60, 60], nudgeMultiplier: 0.5}),
    turn: types.number(0, {range: [-60, 60], nudgeMultiplier: 0.5}),
    y: types.number(0, {range: [-400, 400], nudgeMultiplier: 1}),
    x: num(0, -800, 800),
    roll: num(0, -180, 180),
    perspective: num(2600, 500, 8000),
    pivot: num(8, 0, 100, 'pivot height %'),
  })
  camera.onValuesChange((v) => {
    const {style} = $('.phone')
    style.transform = `perspective(${v.perspective}px) translate(${v.x}px, ${v.y}px) scale(${v.zoom}) rotateX(${v.tilt}deg) rotateY(${v.turn}deg) rotateZ(${v.roll}deg)`
    style.setProperty('--origin', `${v.pivot}%`)
  })
  const extras = addProps(sheet, shell, $)

  const cover = sheet.object('Album cover', {
    turn: types.number(0, {range: [-180, 180], nudgeMultiplier: 1}),
    scale: types.number(1, {range: [0, 1.5], ...fine}),
    glow: types.number(0.4, {range: [0, 1], ...fine}),
    ...extras.coverProps,
  })
  cover.onValuesChange((v) => {
    extras.applyCover(v)
    $('.cover').style.transform = `rotate(${v.turn}deg) scale(${v.scale})`
    $('.cover').style.setProperty('--glow', String(v.glow))
  })

  const lockScreen = sheet.object('Lock screen', {
    clockY: types.number(0, {range: [0, 500], nudgeMultiplier: 1}),
    clockSize: types.number(1, {range: [0.5, 1.5], ...fine}),
    status: types.number(1, {range: [0, 1], ...fine}),
    dim: types.number(0, {range: [0, 1], ...fine}),
    light: types.number(0.62, {range: [-0.2, 1.2], ...fine}),
  })
  lockScreen.onValuesChange((v) => {
    $(
      '.clock',
    ).style.transform = `translateY(${v.clockY}px) scale(${v.clockSize})`
    $('.status').style.opacity = String(v.status)
    $('.screen').style.setProperty('--spill', String(v.dim))
    $('.screen').style.setProperty('--sun', String(v.light))
  })

  // The page can still animate the same elements with GSAP directly.
  const tap = () =>
    gsap.fromTo(
      '.island',
      {scale: 0.9},
      {
        scale: 1,
        duration: 1.1,
        ease: 'elastic.out(1.2, 0.35)',
        overwrite: true,
      },
    )
  $('.island').addEventListener('click', tap)

  void addPlayback(shell, sheet, {loop: true, still: 2.6})
  shell.addAction('Tap the island', tap)
})
