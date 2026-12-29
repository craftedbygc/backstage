import {getProject, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {browserVersionsProvider} from '../../kit/browserVersions'
import {
  demoStudio,
  hasVersionsServer,
  hostedEndpoint,
  LOCAL_VERSIONS_KEY,
  versionsMode,
  versionsSite,
} from '../../kit/demoStudio'
import {dragToMove} from '../../kit/dragProp'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyPlace,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {addBottleParts} from './props'
import {samples} from './samples'
import {backdrop, css, FRAME, markup, page} from './scene'
import state from './state.json'

/**
 * Remote versions as a client sees them: a launch page to rearrange, versions
 * to save, and a developer who merges them.
 *
 * Anyone can try it: versions are kept in the visitor's browser, a few samples
 * among them, and no versions server or account is involved.
 *
 * `?server` uses a real versions server instead, with its sign-in and publish
 * requests. Studio asks for the site's access key the first time.
 * `?backstage=<key>` passes it in the URL (and implies `?server`); Studio
 * stores it and strips it from the address bar.
 *
 * `?mode=dev` is the developer's side, which adds Merge…. "Apply & save to
 * project" there writes `./state.json` through the dev server (revert it with
 * git).
 *
 * Set VITE_BACKSTAGE_VERSIONS_ENDPOINT (and VITE_BACKSTAGE_VERSIONS_SITE) to
 * use another server, e.g. the Cloudflare Worker under `wrangler dev`:
 * http://127.0.0.1:8787/v1.
 */
const mode = versionsMode('remote')

// Studio strips the key from the address, so `server` has to say it for the
// next reload.
const params = new URLSearchParams(location.search)
const onServer =
  hasVersionsServer &&
  (params.has('server') ||
    params.has('backstage') ||
    new URLSearchParams(location.hash.slice(1)).has('backstage'))
if (onServer && !params.has('server')) {
  params.set('server', '')
  history.replaceState(history.state, '', `?${params}${location.hash}`)
}

studio.initialize(
  demoStudio('Remote versions', httpVersionsProvider, {
    askForKey: true,
    mode,
    instead: onServer
      ? undefined
      : browserVersionsProvider({
          key: 'playground/versions/Remote versions',
          projectId: 'Remote versions',
          baseState: state,
          samples,
        }),
  }),
)

const temporary = onServer
  ? ''
  : ' Versions here are temporary and private to this browser.'

const shell = mountDemoShell({
  studio,
  title: 'Remote versions',
  description:
    (mode === 'dev'
      ? 'The developer’s side. Open <strong>Versions</strong> to preview saved versions, or merge one into your state.'
      : 'The reviewer’s side. Open <strong>Versions</strong> to try the saved ones, or drag anything and press <strong>Save version</strong>.') +
    temporary,
  backdrop,
  markup,
  css,
  breakout: 0,
})
const frame = shell.addFrame(FRAME.width, FRAME.height)
frame.element.innerHTML = page
const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!

// Several objects, sheets, folders and prop types, so a merge has something to
// compare.
const project = getProject('Remote versions', {state})
const launch = project.sheet('Launch')

const fine = {nudgeMultiplier: 0.01}
const x = (value: number) => types.number(value, {range: [-300, 1300]})
const y = (value: number) => types.number(value, {range: [-200, 700]})
const reveal = types.number(1, {range: [0, 1], ...fine})

const draggable = (selector: string, object: ISheetObject<any>) =>
  dragToMove({
    element: $(selector),
    studio,
    object,
    get: () => object.value as {x: number; y: number},
    pointer: object.props,
    scale: frame.scale,
  })

// Text is set with the kit's shared type props (`font`, `weight`, `tracking`…)
// on top of this demo's own `x`, `y`, `size` and `color`, which saved versions
// already hold.
const type = (weight: number, leading: number, tracking = 0) => {
  const {text, color, size, x, y, opacity, ...rest} = textProps({
    text: '',
    color: '',
    weight,
    leading,
    tracking,
  })
  return rest
}
const align = (value = 'left') =>
  types.stringLiteral(value as 'left', {
    left: 'Left',
    center: 'Centre',
    right: 'Right',
  })

const headline = launch.object('Headline', {
  text: types.string('Raw green.'),
  x: x(60),
  y: y(150),
  size: types.number(204, {range: [40, 320]}),
  color: types.rgba({r: 0.87, g: 1, b: 0.62, a: 1}),
  reveal,
  ...type(500, 0.92, -0.065),
  opacity: num(1, 0, 1),
})
headline.onValuesChange((v) => {
  const {style} = $('.headline')
  applyText($('.headline span'), {
    ...v,
    size: 1,
    x: 0,
    y: 0,
    rotate: 0,
    opacity: 1,
    blur: 0,
  })
  $('.headline span').style.transform = `translateY(${(1 - v.reveal) * 112}%)`
  style.transform = `translate(${v.x}px, ${v.y}px)`
  style.fontSize = `${v.size}px`
  style.color = v.color.toString()
  applyPlace($('.headline'), {...v, x: 0, y: 0}, {unit: 'px'})
})
draggable('.headline', headline)

const bottle = launch.object('Bottle', {
  x: x(402),
  y: y(66),
  scale: types.number(1, {range: [0.2, 3], ...fine}),
  rotation: types.number(9, {range: [-180, 180]}),
  fill: types.number(0.86, {range: [0, 1], ...fine}),
  tint: types.rgba({r: 0.42, g: 0.8, b: 0.16, a: 1}),
  reveal,
})
bottle.onValuesChange((v) => {
  const {style} = $('.bottle')
  const away = 1 - v.reveal
  style.transform = `translate(${v.x}px, ${v.y + away * 560}px) rotate(${
    v.rotation - away * 50
  }deg) scale(${v.scale})`
  style.setProperty('--fill', String(v.fill))
  style.setProperty('--tint', v.tint.toString())
})
draggable('.bottle', bottle)
addBottleParts(launch, $)

const copy = launch.object('Page / Copy', {
  text: types.string(
    'Crushed stems, wet stone and a little smoke. Our fourth fragrance is out on 9 March.',
  ),
  x: x(724),
  y: y(398),
  opacity: reveal,
  color: colour('#e7f6e1', 0.8),
  size: num(1, 0.4, 4, 'size ×'),
  ...type(400, 1.45),
  width: types.number(250, {range: [60, 800]}),
  align: align(),
})
copy.onValuesChange((v) => {
  const element = $('.copy')
  setVars(element, {'--width': `${v.width}px`})
  element.style.textAlign = v.align
  applyText(element, {...v, x: 0, y: 0}, {unit: 'px'})
  // `transform` and a text node set afresh each time keep the text's
  // antialiasing as it was before the type props came in.
  element.textContent = v.text
  element.style.transform = `translate(${v.x}px, ${v.y}px)`
  element.style.opacity = String(v.opacity)
})
draggable('.copy', copy)

const button = launch.object('Page / Button', {
  label: types.string('Get a sample'),
  x: x(66),
  y: y(408),
  color: types.rgba({r: 0.87, g: 1, b: 0.62, a: 1}),
  opacity: reveal,
  ink: colour('#06180f'),
  size: num(1, 0.4, 4, 'size ×'),
  ...type(500, 1),
  radius: num(99, 0, 99),
  padX: num(20, 0, 80),
  padY: num(13, 0, 60),
  ring: num(0, 0, 8),
  ringColor: colour('#06180f'),
})
button.onValuesChange((v) => {
  const element = $('.cta')
  setVars(element, {
    '--radius': `${v.radius}px`,
    '--pad-x': `${v.padX}px`,
    '--pad-y': `${v.padY}px`,
    '--ring': `${v.ring}px`,
    '--ring-color': v.ringColor,
  })
  element.style.background = v.color.toString()
  applyText(element, {...v, text: v.label, color: v.ink}, {unit: 'px'})
})
draggable('.cta', button)

// Each shape is a clip-path; `burst` is a twelve-point seal.
const burst = `polygon(${Array.from({length: 24}, (_, i) => {
  const r = i % 2 ? 40 : 50
  const a = (i / 24) * Math.PI * 2
  return `${50 + r * Math.sin(a)}% ${50 - r * Math.cos(a)}%`
}).join(',')})`
const shapes = {
  circle: {radius: '50%', clip: 'none'},
  rounded: {radius: '24%', clip: 'none'},
  square: {radius: '0', clip: 'none'},
  diamond: {radius: '0', clip: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)'},
  hexagon: {
    radius: '0',
    clip: 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%)',
  },
  burst: {radius: '0', clip: burst},
}
const {rotate: _turn, ...badgeType} = type(500, 1.15)
const badge = launch.object('Page / Badge', {
  text: types.string('New\nNº 4'),
  x: x(664),
  y: y(44),
  rotation: types.number(12, {range: [-180, 180]}),
  scale: types.number(1, {range: [0, 3], ...fine}),
  color: types.rgba({r: 0.96, g: 0.99, b: 0.93, a: 1}),
  visible: types.boolean(true),
  shape: types.stringLiteral('circle', {
    circle: 'Circle',
    rounded: 'Rounded',
    square: 'Square',
    diamond: 'Diamond',
    hexagon: 'Hexagon',
    burst: 'Burst',
  }),
  width: num(104, 30, 400),
  height: num(104, 30, 400),
  ink: colour('#06180f'),
  size: num(1, 0.4, 4, 'size ×'),
  ...badgeType,
  ring: num(0, 0, 12),
  ringColor: colour('#06180f'),
  opacity: num(1, 0, 1),
  blur: num(0, 0, 40),
})
badge.onValuesChange((v) => {
  const element = $('.badge')
  const shape = shapes[v.shape]
  setVars(element, {
    '--w': `${v.width}px`,
    '--h': `${v.height}px`,
    '--radius': shape.radius,
    '--clip': shape.clip,
    '--ring': `${v.ring}px`,
    '--ring-color': v.ringColor,
    '--size': v.size,
  })
  element.style.transform = `translate(${v.x}px, ${v.y}px) rotate(${v.rotation}deg) scale(${v.scale})`
  element.style.background = v.color.toString()
  element.style.display = v.visible ? '' : 'none'
  applyText($('.badge span'), {
    ...v,
    color: v.ink,
    x: 0,
    y: 0,
    rotate: 0,
    opacity: 1,
    blur: 0,
  })
  applyPlace(element, {...v, x: 0, y: 0, rotate: 0, scale: 1}, {unit: 'px'})
})
draggable('.badge', badge)

const light = project.sheet('Light').object('Backdrop', {
  top: types.rgba({r: 0.02, g: 0.09, b: 0.06, a: 1}),
  bottom: types.rgba({r: 0.05, g: 0.24, b: 0.14, a: 1}),
  glow: types.rgba({r: 0.24, g: 0.56, b: 0.2, a: 0.85}),
  glowX: types.number(50, {range: [0, 100]}),
  vignette: types.number(0.6, {range: [0, 1], ...fine}),
  angle: num(180, 0, 360, 'gradient angle °'),
  glowY: num(48, 0, 100),
  glowWidth: num(34, 5, 120, 'glow width %'),
  glowHeight: num(62, 5, 150, 'glow height %'),
  vignetteColor: colour('#000603'),
  vignetteStart: num(30, 0, 100, 'vignette start %'),
  accent: colour('#ff6a3d', 0, 'second glow'),
  accentX: num(85, 0, 100),
  accentY: num(20, 0, 100),
  accentSize: num(40, 5, 100, 'second glow size %'),
})
light.onValuesChange((v) => {
  setVars($('.backdrop'), {
    '--top': v.top,
    '--bottom': v.bottom,
    '--glow': v.glow,
    '--glow-x': v.glowX,
    '--vignette': v.vignette,
    '--angle': `${v.angle}deg`,
    '--glow-y': v.glowY,
    '--glow-w': `${v.glowWidth}%`,
    '--glow-h': `${v.glowHeight}%`,
    '--vignette-color': v.vignetteColor,
    '--vignette-start': `${v.vignetteStart}%`,
    '--accent': v.accent,
    '--accent-x': `${v.accentX}%`,
    '--accent-y': `${v.accentY}%`,
    '--accent-size': `${v.accentSize}%`,
  })
})
addGrade(shell, launch)

void addPlayback(shell, launch, {still: 5})

for (const [label, value] of [
  ['Reviewer', 'remote'],
  ['Developer', 'dev'],
] as const) {
  const element = shell.addAction(label, () => {
    const search = new URLSearchParams(location.search)
    search.set('mode', value)
    location.search = String(search)
  })
  element.setAttribute('aria-pressed', String(mode === value))
}

if (!onServer) {
  $('.key').remove()
} else if (hostedEndpoint) {
  $('.key span').textContent = 'Sign in with the key for site'
  $('.key code').textContent = versionsSite
  $('.copy-key').remove()
  $('.use-key').remove()
} else {
  $('.key code').textContent = LOCAL_VERSIONS_KEY
  $('.copy-key').addEventListener('click', async () => {
    await navigator.clipboard.writeText(LOCAL_VERSIONS_KEY)
    $('.copy-key').textContent = 'Copied'
    setTimeout(() => ($('.copy-key').textContent = 'Copy'), 1500)
  })
  $('.use-key').addEventListener('click', () => {
    const search = new URLSearchParams(location.search)
    search.set('backstage', LOCAL_VERSIONS_KEY)
    location.search = String(search)
  })
}
