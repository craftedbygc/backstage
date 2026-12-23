import {
  animate,
  createDrawable,
  createTimeline,
  morphTo,
  splitText,
  spring,
  stagger,
} from 'animejs'
import {getProject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  configureBackstageAnime,
  registerAnimeAnimation,
} from '@unseenco/backstage/animejs'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyPlace,
  applyText,
  applyTextStyle,
  colour,
  num,
  placeProps,
  setVars,
  textProps,
  textStyleProps,
} from '../../kit/props'
import {
  coilIndex,
  css,
  EARBUDS,
  FRAME,
  GRID,
  page,
  PORTRAIT,
  SOCKET,
  WATCH,
} from './scene'
import state from './state.json'

/**
 * Anime.js animations and timelines as clips on a Backstage timeline.
 *
 * Each animation is an ordinary Anime.js one with `autoplay: false`, registered
 * with `registerAnimeAnimation()`. `state.json` places them. The mat moves with
 * Backstage keyframes on the same timeline.
 *
 * Anime.js reads start values when an animation is created, so clips that share
 * a property (both landings and the take-off) say where they start: `[from, to]`.
 */
configureBackstageAnime({outlineNamespace: {defaultCollapsed: false}})

const PROJECT_ID = 'Anime.js timelines'
studio.initialize(demoStudio(PROJECT_ID, httpVersionsProvider))

const project = getProject(PROJECT_ID, {state})
const sheet = project.sheet('Charging mat', {animejs: true})

const shell = mountDemoShell({
  studio,
  title: 'Anime.js timelines',
  description:
    'Every clip is an Anime.js animation. Unfold <strong>Watch lands</strong> to retime its spring and the ripple it sends out. The mat turns with Backstage keyframes.',
  css,
  breakout: 0.4,
})
const {element: frame} = shell.addFrame(FRAME.width, FRAME.height, {
  portrait: PORTRAIT,
})
frame.innerHTML = page
const $ = (selector: string) => frame.querySelector<HTMLElement>(selector)!

const coils = frame.querySelectorAll('.coils i')
const cable = createDrawable('.cable path')
const [lineOne, lineTwo] = Array.from(
  frame.querySelectorAll<HTMLElement>('.headline .line'),
  (line) => splitText(line, {chars: {wrap: 'clip'}}).chars,
)

const buildHeadline = () =>
  createTimeline({autoplay: false, defaults: {ease: 'out(4)', duration: 900}})
    .add(lineOne, {id: 'Drop it', y: ['100%', '0%'], delay: stagger(35)}, 0)
    .add(lineTwo, {id: 'anywhere', y: ['100%', '0%'], delay: stagger(35)}, 220)
    .add('.small', {id: 'Small print', opacity: [0, 1], y: [24, 0]}, 700)

/** The coils light up in rings around the one that was hit. */
const buildRipple = (cell: typeof WATCH) => {
  const delay = stagger(65, {grid: GRID, from: coilIndex(cell)})
  return createTimeline({id: 'Ripple', autoplay: false})
    .add(coils, {
      id: 'Swell',
      scale: [1, 3.2],
      '--glow': [0, 1],
      duration: 140,
      ease: 'out(3)',
      delay,
    })
    .add(
      coils,
      {
        id: 'Settle',
        scale: [3.2, 1],
        '--glow': [1, 0],
        duration: 560,
        ease: 'out(3)',
        delay,
      },
      140,
    )
}

const buildLanding = (device: string, cell: typeof WATCH) => () =>
  createTimeline({autoplay: false})
    .add(
      `${device} .body`,
      {
        id: 'Drop',
        scale: [1.9, 1],
        rotate: [-28, 0],
        ease: spring({bounce: 0.42, duration: 520}),
      },
      0,
    )
    .add(`${device} .body`, {id: 'Appear', opacity: [0, 1], duration: 160}, 0)
    .add(
      `${device} .shade`,
      {
        id: 'Shadow',
        x: [120, 0],
        y: [190, 0],
        opacity: [0, 1],
        duration: 380,
        ease: 'out(3)',
      },
      0,
    )
    .label('touchdown', 230)
    .sync(buildRipple(cell), 'touchdown')

const buildTakeOff = () =>
  createTimeline({autoplay: false, defaults: {duration: 420, ease: 'in(3)'}})
    .add('.watch .body', {id: 'Watch', scale: [1, 1.7], opacity: [1, 0]}, 0)
    .add(
      '.earbuds .body',
      {id: 'Earbuds', scale: [1, 1.7], opacity: [1, 0]},
      90,
    )
    .add('.shade', {id: 'Shadows', opacity: [1, 0], y: [0, 120]}, 0)
    .add([...lineOne, ...lineTwo], {id: 'Headline', y: ['0%', '-100%']}, 120)
    .add('.small', {id: 'Small print', opacity: [1, 0]}, 120)
    .label('lights out', 420)
    .add(
      coils,
      {
        id: 'Power off',
        opacity: [1, 0],
        duration: 300,
        delay: stagger(35, {grid: GRID, from: 'center', reversed: true}),
      },
      'lights out',
    )
    .add(
      cable,
      {id: 'Unplug', draw: ['0 1', '0 0'], duration: 700},
      'lights out',
    )

void project.ready.then(() => {
  const timelines = {
    Headline: buildHeadline,
    'Watch lands': buildLanding('.watch', WATCH),
    'Earbuds land': buildLanding('.earbuds', EARBUDS),
    'Take off': buildTakeOff,
  }
  for (const [label, build] of Object.entries(timelines)) {
    registerAnimeAnimation(build(), sheet, {
      label,
      // Used when a child's new timing can't be applied to the timeline as is.
      onRebuildTimeline: build,
    })
  }

  // Single animations are clips without steps.
  registerAnimeAnimation(
    animate(cable, {
      draw: ['0 0', '0 1'],
      duration: 1100,
      ease: 'inOut(3)',
      autoplay: false,
    }),
    sheet,
    {label: 'Cable'},
  )
  registerAnimeAnimation(
    animate(coils, {
      opacity: [0, 1],
      duration: 300,
      ease: 'out(2)',
      delay: stagger(45, {grid: GRID, from: coilIndex(SOCKET)}),
      autoplay: false,
    }),
    sheet,
    {label: 'Power on'},
  )
  registerAnimeAnimation(
    animate('.halo', {
      scale: [1, 1.12],
      opacity: [0.9, 0],
      duration: 900,
      ease: 'inOut(2)',
      loop: true,
      alternate: true,
      autoplay: false,
    }),
    sheet,
    {label: 'Pulse'},
  )
  registerAnimeAnimation(
    animate('.bolt', {
      d: morphTo('#tick'),
      duration: 500,
      ease: 'inOut(3)',
      autoplay: false,
    }),
    sheet,
    {label: 'Bolt to tick'},
  )

  // `callbacks: true` runs onUpdate wherever the playhead goes.
  const level = $('.level')
  registerAnimeAnimation(
    animate(createDrawable('.ring'), {
      draw: ['0 0', '0 1'],
      duration: 3600,
      ease: 'inOut(1.6)',
      autoplay: false,
      onUpdate: ({progress}) => {
        level.textContent = String(Math.round(progress * 100))
      },
    }),
    sheet,
    {label: 'Charge', callbacks: true},
  )

  sheet
    .object('Page / Colours', {
      background: colour('#cbbfff'),
      ink: colour('#1c1136'),
      light: colour('#ff6a3d', 1, 'charging light'),
    })
    .onValuesChange((v) =>
      setVars(shell.page, {
        '--page': v.background,
        '--ink': v.ink,
        '--lit': v.light,
      }),
    )

  sheet
    .object('Mat', {
      x: num(0, -800, 800),
      y: num(0, -600, 600),
      zoom: num(1, 0.3, 3),
      turn: num(0, -180, 180),
      tilt: num(0, -70, 70),
      color: colour('#1c1136'),
      coils: colour('#5a45a8'),
    })
    .onValuesChange((v) => {
      const mat = $('.mat')
      mat.style.transform = `perspective(2400px) translate(${v.x}px, ${v.y}px) scale(${v.zoom}) rotateX(${v.tilt}deg) rotateZ(${v.turn}deg)`
      setVars(mat, {'--slab': v.color, '--coil': v.coils})
    })

  for (const [name, selector, turn] of [
    ['Watch', '.watch', 24],
    ['Earbuds', '.earbuds', -14],
  ] as const) {
    sheet
      .object(name, {...placeProps(), rotate: num(turn, -180, 180)})
      .onValuesChange((v) => applyPlace($(selector), v, {unit: 'px'}))
  }

  sheet
    .object(
      'Headline',
      textStyleProps({
        color: '#1c1136',
        weight: 600,
        tracking: -0.055,
        leading: 1.16,
      }),
    )
    .onValuesChange((v) => applyTextStyle($('.headline'), v, {unit: 'px'}))
  sheet
    .object(
      'Brand',
      textProps({
        text: 'Lily',
        color: '#1c1136',
        weight: 600,
        tracking: -0.03,
        leading: 1,
      }),
    )
    .onValuesChange((v) => applyText($('.brand'), v, {unit: 'px'}))
  addGrade(shell, sheet)

  void addPlayback(shell, sheet, {loop: true, still: 6})
})
