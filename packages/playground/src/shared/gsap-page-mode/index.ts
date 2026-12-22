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
import studio from '@unseenco/backstage/studio'
import {
  bindGsapTickerToRafDriver,
  configureBackstageGsap,
  registerAllGsapScrollTriggers,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'
import {mountDemoShell} from '../../kit/demoShell'
import {
  hidePageModeDemoForRemoteEditor,
  isRemotePageModeEditorWindow,
} from '../../kit/remoteEditorPageModeDemo'
import {acts, css, markup} from './scene'
import state from './state.json'

/**
 * Page mode: the page's scroll position is the playhead.
 *
 * `?scroll=` picks who scrolls. The scene and its animations are the same for
 * all three; only the wiring in `connectScroll()` differs.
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

studio.initialize({rafDriver})

const demo = document.createElement('main')
demo.id = 'demo-root'
demo.dataset.axis = axis
demo.innerHTML = markup
document.body.append(demo)

const shell = mountDemoShell({
  studio,
  title: 'GSAP page mode',
  description:
    'The timeline runs from 0 to 100% of the page. <strong>ScrollTriggers</strong> appear as clips next to tweens and keyframes.',
  css,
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

const $ = (selector: string) => demo.querySelector<HTMLElement>(selector)!

const project = getProject('GSAP page mode demo', {state})

void Promise.all([project.ready, connectScroll()]).then(([, driver]) => {
  const sheet = project.sheet('Page', {
    sequenceMode: 'page',
    gsap: true,
    // The remote editor window has no page of its own to scroll.
    ...(remoteEditor ? {} : {scrollDriver: driver}),
  })

  // Backstage keyframes.
  const height = types.number(0, {range: [-1, 1], nudgeMultiplier: 0.01})
  const sky = sheet.object('Sky', {
    sky: types.rgba({r: 0.23, g: 0.16, b: 0.36, a: 1}),
    horizon: types.rgba({r: 0.95, g: 0.55, b: 0.42, a: 1}),
    sun: height,
    moon: height,
  })
  sky.onValuesChange((v) => {
    const scene = $('.scene')
    scene.style.setProperty('--sky', String(v.sky))
    scene.style.setProperty('--horizon', String(v.horizon))
    // 1 is high in the sky, 0 on the horizon, below 0 hidden by the sea.
    $('.sun').style.transform = `translate(-24vw, ${-v.sun * 34}vh)`
    $('.moon').style.transform = `translate(-20vw, ${-v.moon * 34}vh)`
  })

  // Tweens, placed anywhere on the timeline.
  registerGsapAnimation(
    gsap.to('.stars i', {
      opacity: (i: number) => 0.35 + (i % 4) * 0.2,
      stagger: {each: 0.02, from: 'random'},
      duration: 0.6,
      paused: true,
    }),
    sheet,
    {label: 'Stars / Appear'},
  )
  registerGsapAnimation(
    gsap.to('.stars', {opacity: 0, duration: 1, paused: true}),
    sheet,
    {label: 'Stars / Fade'},
  )
  const buildLighthouse = () =>
    gsap
      .timeline({paused: true})
      .to('.lamp', {id: 'Lamp on', opacity: 1, duration: 0.2})
      .to('.beam', {id: 'Beam on', opacity: 1, duration: 0.3}, '<')
      .fromTo(
        '.beam',
        {rotation: 196},
        {id: 'Sweep', rotation: 344, duration: 2, ease: 'sine.inOut'},
        '<',
      )
      .to('.beam, .lamp', {id: 'Off', opacity: 0, duration: 0.3})
  registerGsapAnimation(buildLighthouse(), sheet, {
    label: 'Lighthouse',
    onRebuildTimeline: buildLighthouse,
  })

  // ScrollTriggers keep their own start and end, measured from the page.
  acts.forEach(({name}, i) => {
    const section = $(`[data-act="${name}"]`)
    const act = section.querySelector('.act')!
    const timeline = gsap.timeline({
      scrollTrigger: {
        id: name,
        trigger: section,
        start: i === 0 ? 'top top' : 'top 45%',
        end: i === acts.length - 1 ? 'bottom bottom' : 'bottom 55%',
        scrub: true,
      },
    })
    if (i > 0) timeline.from(act, {id: 'In', opacity: 0, duration: 1})
    timeline.to(act, {id: 'Hold', opacity: 1, duration: 2})
    if (i < acts.length - 1)
      timeline.to(act, {id: 'Out', opacity: 0, duration: 1})
  })
  ScrollTrigger.create({
    id: 'Boat',
    trigger: '.track',
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    animation: gsap.fromTo(
      '.boat',
      {x: '16vw', rotation: -3},
      {x: '48vw', rotation: 3, ease: 'none'},
    ),
  })
  registerAllGsapScrollTriggers(sheet)
})
