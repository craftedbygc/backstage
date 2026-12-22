import gsap from 'gsap'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {
  configureBackstagePageScroll,
  createDefaultPageScrollDriver,
  createRafDriver,
  getProject,
  setCoreRafDriver,
  types,
} from '@unseenco/backstage'
import type {ScrollDriver} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  bindGsapTickerToRafDriver,
  configureBackstageGsap,
  registerAllGsapScrollTriggers,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addGrade, colour} from '../../kit/props'
import {
  hidePageModeDemoForRemoteEditor,
  isRemotePageModeEditorWindow,
} from '../../kit/remoteEditorPageModeDemo'
import {acts, backdrop, css, markup, track} from './scene'
import {addPageObjects} from './pageProps'
import state from './state.json'
import {createView} from './view'

/**
 * Page mode: the page's scroll position is the playhead.
 *
 * Three kinds of animation share the timeline: Backstage keyframes (the lens,
 * the camera and the light), GSAP tweens (the labels) and ScrollTriggers (the
 * copy).
 *
 * `?scroll=` picks who scrolls. The animations are the same for all three; only
 * the wiring in `connectScroll()` differs.
 */
const modes = {
  vertical: 'Vertical',
  horizontal: 'Horizontal',
  lenis: 'Lenis',
} as const
type Mode = keyof typeof modes
const requested = new URLSearchParams(location.search).get('scroll')
const mode: Mode =
  requested && requested in modes ? (requested as Mode) : 'vertical'
const axis = mode === 'horizontal' ? 'horizontal' : 'vertical'
const remoteEditor = isRemotePageModeEditorWindow()

gsap.registerPlugin(ScrollTrigger)

const rafDriver = createRafDriver({name: 'gsap-page-mode'})
setCoreRafDriver(rafDriver)
bindGsapTickerToRafDriver(rafDriver, gsap)

configureBackstagePageScroll({axis})
configureBackstageGsap({
  namespace: 'GSAP',
  outlineNamespace: {defaultCollapsed: false},
  pageScroll: {axis},
})

studio.initialize({
  ...demoStudio('GSAP page mode', httpVersionsProvider),
  rafDriver,
})

const demo = document.createElement('div')
demo.id = 'demo-root'
demo.dataset.axis = axis
demo.innerHTML = `<div class="track">${track}</div>`
document.body.append(demo)

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  title: 'GSAP page mode',
  description:
    'Scroll, or drag the playhead: they are the same thing. <strong>ScrollTriggers</strong> sit next to tweens and keyframes.',
  canvas,
  backdrop,
  markup,
  css,
  breakout: 0.2,
})
for (const [key, label] of Object.entries(modes)) {
  shell
    .addAction(label, () => {
      location.search = `?scroll=${key}`
    })
    .setAttribute('aria-pressed', String(key === mode))
}

if (remoteEditor) {
  hidePageModeDemoForRemoteEditor()
  shell.root.hidden = true
}

async function connectScroll(): Promise<ScrollDriver> {
  // Native document scroll, along the axis configured above.
  if (mode !== 'lenis') return createDefaultPageScrollDriver()

  const [{default: Lenis}, {createLenisScrollDriver}] = await Promise.all([
    import('lenis'),
    import('@unseenco/backstage/lenis'),
  ])
  const lenis = new Lenis({lerp: 0.08, smoothWheel: true})
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)
  return createLenisScrollDriver(lenis)
}

const project = getProject('GSAP page mode', {state})
const fine = {nudgeMultiplier: 0.01}

void Promise.all([
  project.ready,
  connectScroll(),
  // The engraving is drawn with it.
  document.fonts.load("500 40px 'Geist'"),
]).then(([, driver]) => {
  const sheet = project.sheet('Page', {
    sequenceMode: 'page',
    gsap: true,
    // The remote editor window has no page of its own to scroll.
    ...(remoteEditor ? {} : {scrollDriver: driver}),
  })

  // Backstage keyframes.
  const lens = sheet.object('Lens', {
    turn: types.number(38, {range: [-360, 360]}),
    tilt: types.number(8, {range: [-90, 90]}),
    roll: types.number(0, {range: [-180, 180]}),
    x: types.number(1.6, {range: [-6, 6], ...fine}),
    y: types.number(0, {range: [-3, 3], ...fine}),
    z: types.number(0, {range: [-8, 8], ...fine, label: 'depth'}),
    scale: types.number(1, {range: [0, 3], ...fine}),
    explode: types.number(0, {range: [0, 1], ...fine}),
    focus: types.number(0, {range: [-90, 90], label: 'focus ring'}),
    aperture: types.number(1.2, {range: [1.2, 16], nudgeMultiplier: 0.1}),
  })
  const camera = sheet.object('Camera', {
    distance: types.number(10, {range: [3, 30], ...fine}),
    height: types.number(0, {range: [-6, 6], ...fine}),
    side: types.number(0, {range: [-6, 6], ...fine}),
    orbit: types.number(0, {range: [-180, 180]}),
    roll: types.number(0, {range: [-180, 180]}),
    lens: types.number(24, {range: [8, 70], label: 'field of view'}),
  })
  const light = sheet.object('Light', {
    turn: types.number(0, {range: [-180, 180]}),
    softbox: types.number(1, {range: [0, 4], ...fine}),
    coating: types.number(1, {range: [0, 4], ...fine}),
    edges: types.number(0, {range: [0, 4], label: 'glass edges', ...fine}),
    backdrop: types.rgba({r: 0.07, g: 0.075, b: 0.09, a: 1}),
    room: colour('#121418', 1, 'studio walls'),
  })
  if (!remoteEditor) createView({canvas, shell, sheet, lens, camera, light})
  addPageObjects(shell, sheet)
  addGrade(shell, sheet)

  // Tweens, placed anywhere on the timeline.
  registerGsapAnimation(
    gsap.to('.tag', {
      opacity: 1,
      stagger: {each: 0.12},
      duration: 0.6,
      paused: true,
    }),
    sheet,
    {label: 'Labels / Appear'},
  )
  registerGsapAnimation(
    gsap.to('.tags', {opacity: 0, duration: 1, paused: true}),
    sheet,
    {label: 'Labels / Fade'},
  )

  // A plain mouse wheel should move a sideways page too.
  if (axis === 'horizontal') {
    addEventListener('wheel', ({target, deltaX, deltaY, shiftKey}) => {
      const overStudio = (target as Element).closest?.(
        '#backstagejs-studio-root',
      )
      if (overStudio || shiftKey || Math.abs(deltaX) > Math.abs(deltaY)) return
      window.scrollBy({left: deltaY})
    })
  }

  // ScrollTriggers keep their own start and end, measured from the page.
  acts.forEach((name, i) => {
    const copy = `[data-copy="${name}"]`
    const [near, far] =
      axis === 'horizontal' ? ['left', 'right'] : ['top', 'bottom']
    const timeline = gsap.timeline({
      scrollTrigger: {
        id: name,
        trigger: `[data-act="${name}"]`,
        start: i === 0 ? `${near} ${near}` : `${near} 60%`,
        end: i === acts.length - 1 ? `${far} ${far}` : `${far} 60%`,
        horizontal: axis === 'horizontal',
        scrub: true,
      },
    })
    if (i > 0) {
      timeline.fromTo(
        copy,
        {autoAlpha: 0, y: 40},
        {id: 'In', autoAlpha: 1, y: 0, duration: 1},
      )
    }
    timeline.to(copy, {id: 'Hold', autoAlpha: 1, duration: 3})
    if (i < acts.length - 1) {
      timeline.to(copy, {id: 'Out', autoAlpha: 0, y: -40, duration: 1})
    }
  })
  registerAllGsapScrollTriggers(sheet)
})
