import gsap from 'gsap'
import {
  createRafDriver,
  getProject,
  setCoreRafDriver,
  types,
} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {
  bindGsapTickerToRafDriver,
  configureBackstageGsap,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup} from './scene'
import state from './state.json'

/**
 * GSAP tweens and timelines as clips on a Backstage timeline.
 *
 * Each animation is an ordinary paused GSAP tween, registered with
 * `registerGsapAnimation()`. `state.json` places them; the cover is animated
 * with Backstage keyframes on the same timeline.
 */
const rafDriver = createRafDriver({name: 'gsap-time-mode'})
setCoreRafDriver(rafDriver)
// GSAP owns the clock, so its tweens and Backstage's keyframes stay in step.
bindGsapTickerToRafDriver(rafDriver, gsap)
configureBackstageGsap({
  namespace: 'GSAP',
  outlineNamespace: {defaultCollapsed: false},
})

studio.initialize({rafDriver})

const project = getProject('GSAP tweens demo', {state})
const sheet = project.sheet('Player', {gsap: true})

const shell = mountDemoShell({
  studio,
  title: 'GSAP tweens',
  description:
    'Move or stretch the clips to retime each tween. The cover uses Backstage keyframes. Unfold <strong>Equaliser</strong> to edit the steps of its timeline.',
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!
const queue = $('.queue')
const bars = shell.frame.querySelectorAll('.bars i')

const hidden = {autoAlpha: 0, x: -40}
const shown = {autoAlpha: 1, x: 0}

void project.ready.then(() => {
  registerGsapAnimation(
    gsap.fromTo(queue, hidden, {
      ...shown,
      duration: 0.6,
      ease: 'power3.out',
      paused: true,
    }),
    sheet,
    {label: 'Queue / Open'},
  )
  registerGsapAnimation(
    gsap.fromTo(queue, shown, {
      ...hidden,
      duration: 0.4,
      ease: 'power2.in',
      paused: true,
      // Don't show the queue's end state until this clip plays.
      immediateRender: false,
    }),
    sheet,
    {label: 'Queue / Close'},
  )
  registerGsapAnimation(
    gsap.fromTo(
      '.play',
      {scale: 0.7},
      {scale: 1, duration: 1.1, ease: 'elastic.out(1, 0.35)', paused: true},
    ),
    sheet,
    {label: 'Play button'},
  )

  // A timeline shows its children under the clip. The rebuild callback is used
  // when a child's new timing can't be applied to the existing timeline.
  const buildEqualiser = () =>
    gsap
      .timeline({paused: true})
      .to(bars, {
        id: 'Rise',
        scaleY: (i: number) => 0.45 + 0.55 * Math.abs(Math.sin(i * 1.3)),
        duration: 0.5,
        stagger: 0.02,
        ease: 'back.out(2)',
      })
      .to(bars, {
        id: 'Dance',
        scaleY: (i: number) => 0.3 + 0.6 * Math.abs(Math.cos(i * 2.1)),
        duration: 0.9,
        stagger: {each: 0.03, from: 'center'},
        ease: 'sine.inOut',
      })
      .to(bars, {
        id: 'Settle',
        scaleY: 0.12,
        duration: 0.7,
        stagger: 0.012,
        ease: 'power2.inOut',
      })
  registerGsapAnimation(buildEqualiser(), sheet, {
    label: 'Equaliser',
    onRebuildTimeline: buildEqualiser,
  })

  const cover = sheet.object('Cover', {
    rotation: types.number(0, {range: [-180, 180]}),
    scale: types.number(1, {range: [0.5, 1.5]}),
    glow: types.number(0.3, {range: [0, 1]}),
  })
  cover.onValuesChange((v) => {
    $('.cover').style.transform = `rotate(${v.rotation}deg) scale(${v.scale})`
    $('.cover').style.setProperty('--glow', String(v.glow))
  })

  shell.addAction(
    'Play',
    () => {
      sheet.sequence.position = 0
      void sheet.sequence.play()
    },
    {primary: true},
  )
  // The page can still animate the same elements with GSAP directly.
  shell.addAction('Toggle queue', () => {
    const isOpen = gsap.getProperty(queue, 'opacity') === 1
    gsap.to(queue, {...(isOpen ? hidden : shown), duration: 0.35})
  })
})
