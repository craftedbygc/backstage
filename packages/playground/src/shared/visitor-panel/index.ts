import {getProject, types} from '@unseenco/backstage'
import {controls} from '@unseenco/backstage/controls'
import '@unseenco/backstage/controls/elements'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {fitCanvas, loop} from '../../kit/gl'
import {addPlayback} from '../../kit/playback'
import {addGrade, colour, num, setVars} from '../../kit/props'
import {looks} from './looks'
import {drawPoster, shapes} from './poster'
import state from './state.json'

/**
 * The ready-made panel: `<bs-panel>` makes a control for each prop it's given.
 * The page only says which props, and how the panel looks.
 */
studio.initialize(demoStudio('Visitor panel', httpVersionsProvider))
// Opens the way a visitor would see it.
studio.ui.hide()

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Visitor panel',
  description:
    'The panel is <code>&lt;bs-panel&gt;</code>: one control for each prop, made for you. Try it in another look.',
  markup: `
    <bs-panel heading="Your poster">
      <button class="shuffle">Shuffle</button>
      <button class="download">Download</button>
    </bs-panel>
  `,
  css: `
.pg-page { background: var(--wall); }
bs-panel {
  position: absolute;
  right: clamp(12px, 3cqw, 40px);
  top: 50%;
  translate: 0 -50%;
  width: 288px;
  max-height: calc(100cqh - 24px);
}
@container stage (max-width: 640px) {
  bs-panel {
    right: 12px;
    top: auto;
    bottom: 12px;
    translate: none;
    width: calc(100% - 24px);
    max-height: 46cqh;
  }
}
`,
})

const project = getProject('Visitor panel', {state})
const sheet = project.sheet('Studio')

const poster = sheet.object('Poster', {
  title: types.string('Sierra', {label: 'Title'}),
  shape: types.stringLiteral(
    'portrait',
    {portrait: 'Tall', square: 'Square', landscape: 'Wide'},
    {as: 'switch', label: 'Shape'},
  ),
  paper: colour('#f3ead9', 1, 'Paper'),
  ink: colour('#1d2a3a', 1, 'Ink'),
  ridges: types.compound(
    {
      lines: types.number(44, {
        range: [6, 90],
        nudgeMultiplier: 1,
        precision: 0,
      }),
      height: num(250, 0, 420),
      detail: num(5, 1, 12),
      wander: types.number(3.2, {nudgeMultiplier: 0.02, precision: 2}),
      weight: num(1.6, 0.5, 6),
    },
    {label: 'Ridges'},
  ),
  sun: types.compound(
    {
      isOut: types.boolean(true, {label: 'Sun is out'}),
      size: num(120, 20, 260),
      rise: num(0.62, 0, 1),
      color: colour('#e8512f', 1, 'Colour'),
    },
    {label: 'Sun'},
  ),
  type: types.compound(
    {
      font: types.stringLiteral(
        'grotesk',
        {grotesk: 'Grotesk', serif: 'Serif', mono: 'Mono'},
        {label: 'Typeface'},
      ),
      size: num(1, 0.3, 1),
    },
    {label: 'Lettering'},
  ),
})
const wall = sheet.object('Page / Wall', {
  color: colour('#d9d4ca'),
  shadow: num(0.3, 0, 1),
})
addGrade(shell, sheet)
wall.onValuesChange((v) => setVars(shell.root, {'--wall': v.color}))

const visitor = controls([poster.props])
const panel = document.querySelector('bs-panel')!
panel.controls = visitor

let look = 0
const showLook = () => {
  panel.theme = looks[look].theme
  return `Look: ${looks[look].name}`
}
shell.addAction(showLook(), (button) => {
  look = (look + 1) % looks.length
  button.textContent = showLook()
})

const inks = [
  ['#f3ead9', '#1d2a3a', '#e8512f'],
  ['#12182b', '#e9e4d4', '#ffb84d'],
  ['#ffd9e3', '#7a1f3d', '#ff5c7a'],
  ['#dfe9dc', '#1f4a3a', '#f2a03d'],
  ['#fff3c4', '#2b2f77', '#ff6f59'],
]
panel.querySelector<HTMLElement>('.shuffle')!.onclick = () => {
  const between = (min: number, max: number) =>
    min + Math.random() * (max - min)
  const [paper, ink, sun] = inks[Math.floor(Math.random() * inks.length)]
  visitor.set(poster.props, {
    paper,
    ink,
    ridges: {
      lines: Math.round(between(14, 80)),
      height: Math.round(between(120, 400)),
      detail: Math.round(between(2, 10)),
      wander: Math.round(between(0, 60)),
    },
    sun: {
      size: Math.round(between(50, 220)),
      rise: Math.round(between(30, 90)) / 100,
      color: sun,
    },
  })
}

panel.querySelector<HTMLElement>('.download')!.onclick = () => {
  const print = document.createElement('canvas')
  const [width, height] = shapes[poster.value.shape]
  Object.assign(print, {width: width * 2, height: height * 2})
  const ctx = print.getContext('2d')!
  ctx.scale(2, 2)
  drawPoster(ctx, poster.value)
  const link = document.createElement('a')
  link.download = 'poster.png'
  link.href = print.toDataURL()
  link.click()
}

const ctx = canvas.getContext('2d')!
loop(() => {
  const scale = fitCanvas(canvas)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)

  // Next to the panel, or above it when there's no room.
  const area = shell.freeArea()
  const isNarrow = shell.stage.clientWidth <= 640
  const room = isNarrow
    ? {width: area.width - 32, height: area.height * 0.5 - 28}
    : {width: area.width - 288 - 120, height: area.height - 56}
  const [width, height] = shapes[poster.value.shape]
  const fit = Math.max(0, Math.min(room.width / width, room.height / height))
  ctx.translate(
    area.x + (isNarrow ? area.width : area.width - 288 - 40) / 2,
    area.y + (isNarrow ? area.height * 0.25 : area.height / 2),
  )
  ctx.scale(fit, fit)
  ctx.translate(-width / 2, -height / 2)

  ctx.shadowColor = `rgb(40 30 20 / ${wall.value.shadow})`
  ctx.shadowBlur = 50 * fit * scale
  ctx.shadowOffsetY = 22 * fit * scale
  ctx.fillRect(0, 0, width, height)
  ctx.shadowColor = 'transparent'
  drawPoster(ctx, poster.value)
})
void addPlayback(shell, sheet, {still: 4})
