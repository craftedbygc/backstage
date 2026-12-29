import {getProject, onChange, types, val} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createFullscreenShader, fitCanvas, loop} from '../../kit/gl'
import {prefersReducedMotion} from '../../kit/playback'
import {addGrade, applyText, colour, num, textProps} from '../../kit/props'
import {ridge} from './ridge.glsl'
import state from './state.json'

/**
 * One background behind three pages. `Background` is a sheet with a day in its
 * sequence, from dawn to dusk. Each page's own sheet has a clip of it, so
 * playing a page plays its part of the day: nothing here moves the background.
 */
studio.initialize(demoStudio('Shared background', httpVersionsProvider))

const pages = [
  {
    name: 'Home',
    title: 'Up before the sun',
    copy: 'A cabin on the ridge, four hours from the city and a long way from it.',
  },
  {
    name: 'Journal',
    title: 'Notes from the ridge',
    copy: 'What the light did, who walked past and what was for supper.',
  },
  {
    name: 'Visit',
    title: 'Stay for a day',
    copy: 'Come at dawn, leave at dusk. The kettle is always on.',
  },
]

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Shared background',
  description:
    'Every page plays its own part of the <strong>Background</strong> sheet. Drag, stretch or trim the clip under <strong>Sheets</strong> in the sequencer.',
  markup: `
    <nav>${pages.map(({name}) => `<button data-link="${name}">${name}</button>`).join('')}</nav>
    ${pages.map(({name}) => `<article data-page="${name}"><h2></h2><p></p></article>`).join('')}
  `,
  css: `
    .pg-stage { container-type: size; color: #fff; }
    .pg-stage nav {
      position: absolute;
      top: 4cqh;
      left: 0;
      right: 0;
      display: flex;
      justify-content: center;
      gap: 4px;
      z-index: 1;
    }
    .pg-stage nav button {
      padding: 6px 14px;
      border: 0;
      border-radius: 99px;
      background: none;
      color: inherit;
      font: 500 14px/20px var(--pg-font);
      cursor: pointer;
    }
    .pg-stage nav button:hover { background: rgb(255 255 255 / 0.12); }
    .pg-stage nav [aria-current] { background: rgb(255 255 255 / 0.2); }
    article {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 17cqh 5cqw 0;
      text-align: center;
      pointer-events: none;
    }
    article:not([data-shown]) { visibility: hidden; }
    article h2 {
      margin: 0;
      font-size: calc(clamp(28px, min(8.5cqw, 15cqh), 96px) * var(--size, 1));
    }
    article p {
      margin: 2cqh 0 0;
      max-width: 34em;
      font-size: calc(clamp(13px, 1.9cqw, 19px) * var(--size, 1));
    }
  `,
})

const project = getProject('Shared background', {state})

// --- The background --------------------------------------------------------

const background = project.sheet('Background')
const sky = background.object('Sky', {
  top: colour('#24304f'),
  bottom: colour('#f2a27a'),
})
const sun = background.object('Sun', {
  x: num(-0.7, -2, 2),
  y: num(-0.35, -1, 2),
  size: num(0.13, 0, 0.6),
  glow: num(0.8, 0, 2),
  color: colour('#ffe2b8'),
})
const ridges = background.object('Ridges', {
  pan: types.number(0, {range: [-10, 10]}),
  height: num(0.7, 0, 2),
  level: num(-0.05, -1, 1),
  far: colour('#c98a83'),
  near: colour('#1c2233'),
})

const {draw} = createFullscreenShader(canvas, ridge)
loop(() => {
  const ratio = fitCanvas(canvas, 0.75)
  const area = shell.freeArea()
  draw({
    uResolution: [canvas.width, canvas.height],
    uCenter: [
      (area.x + area.width / 2) * ratio,
      canvas.height - (area.y + area.height / 2) * ratio,
    ],
    uUnit: (area.height / 2) * ratio,
    uTop: sky.value.top,
    uBottom: sky.value.bottom,
    uSun: [sun.value.x, sun.value.y],
    uSunSize: sun.value.size,
    uGlow: sun.value.glow,
    uSunColor: sun.value.color,
    uPan: ridges.value.pan,
    uHeight: ridges.value.height,
    uLevel: ridges.value.level,
    uFar: ridges.value.far,
    uNear: ridges.value.near,
  })
})

// --- The pages -------------------------------------------------------------

const views = pages.map(({name, title, copy}) => {
  const sheet = project.sheet(name)
  const article = shell.stage.querySelector(`[data-page="${name}"]`)!
  for (const [key, selector, design] of [
    ['Title', 'h2', {text: title, weight: 600, tracking: -0.045, leading: 1}],
    ['Copy', 'p', {text: copy, weight: 450, tracking: -0.005, leading: 1.4}],
  ] as const) {
    const element = article.querySelector<HTMLElement>(selector)!
    sheet
      .object(key, textProps({...design, color: '#ffffff'}))
      .onValuesChange((v) => applyText(element, v))
  }
  return {name, sheet, sequence: sheet.sequence}
})
addGrade(shell, background)

let shown = ''
function show(name: string) {
  if (shown === name) return
  shown = name
  for (const {name: other, sequence} of views) {
    if (other !== name) sequence.pause()
    shell.stage
      .querySelector(`[data-page="${other}"]`)!
      .toggleAttribute('data-shown', other === name)
    const link = shell.stage.querySelector(`[data-link="${other}"]`)!
    if (other === name) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

function open(name: string) {
  const {sequence} = views.find((view) => view.name === name)!
  show(name)
  const end = val(sequence.pointer.length)
  sequence.position = prefersReducedMotion ? end : 0
  if (!prefersReducedMotion) void sequence.play()
}

/** The page whose sheet, or an object on it, is selected in Studio. */
const selectedPage = () => {
  const ids: string[] = studio.selection.map(({address}) => address.sheetId)
  return views.find(({name}) => ids.includes(name))
}

/** Selects a page's sheet, unless the selection is on that page already. */
function select(name: string) {
  const view = views.find((other) => other.name === name)!
  if (selectedPage() !== view) studio.setSelection([view.sheet])
}

void project.ready.then(() => {
  const button = shell.addAction('Replay', () => open(shown), {primary: true})
  for (const {name, sequence} of views) {
    shell.stage
      .querySelector(`[data-link="${name}"]`)!
      .addEventListener('click', () => {
        open(name)
        select(name)
      })
    // Scrubbing a page's timeline in Studio goes to that page
    onChange(sequence.pointer.position, () => show(name))
    onChange(sequence.pointer.playing, () => {
      button.disabled = views.some((v) => val(v.sequence.pointer.playing))
    })
  }

  // Goes on from the page that was selected before a reload
  open(selectedPage()?.name ?? 'Home')
  if (studio.selection.length === 0) select(shown)

  // Selecting a page in Studio's outline goes to it, at its own playhead
  studio.onSelectionChange(() => {
    const page = selectedPage()
    if (!page || page.name === shown) return
    // The text isn't in yet at the start, so play it in
    if (page.sequence.position === 0) return open(page.name)
    show(page.name)
    // Moves the background to where this page has it
    page.sequence.position = page.sequence.position
  })
})
