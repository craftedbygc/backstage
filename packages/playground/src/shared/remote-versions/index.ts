import {getProject, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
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
import {backdrop, css, FRAME, markup, page} from './scene'
import state from './state.json'

/**
 * Remote versions as a client sees them: a launch page to rearrange, versions
 * to save, and a developer who merges them.
 *
 * Every demo can save versions; this one also shows the sign-in. Studio asks
 * for the site's access key the first time. `?gui=<key>` passes it in the URL,
 * and Studio stores it and strips it from the address bar.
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
studio.initialize(
  demoStudio('Remote versions', httpVersionsProvider, {askForKey: true, mode}),
)

const shell = mountDemoShell({
  studio,
  title: 'Remote versions',
  description: !hasVersionsServer
    ? 'This one needs a versions server, so run it locally with <code>yarn playground</code>.'
    : mode === 'dev'
    ? 'The developer’s side. Open <strong>Versions</strong> to preview what reviewers saved, or merge it into your state.'
    : 'The reviewer’s side. Drag anything on the page, then press <strong>Save version</strong> in the toolbar.',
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

const headline = launch.object('Headline', {
  text: types.string('Raw green.'),
  x: x(60),
  y: y(150),
  size: types.number(204, {range: [40, 320]}),
  color: types.rgba({r: 0.87, g: 1, b: 0.62, a: 1}),
  reveal,
})
headline.onValuesChange((v) => {
  const {style} = $('.headline')
  $('.headline span').textContent = v.text
  $('.headline span').style.transform = `translateY(${(1 - v.reveal) * 112}%)`
  style.transform = `translate(${v.x}px, ${v.y}px)`
  style.fontSize = `${v.size}px`
  style.color = v.color.toString()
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

const copy = launch.object('Page / Copy', {
  text: types.string(
    'Crushed stems, wet stone and a little smoke. Our fourth fragrance is out on 9 March.',
  ),
  x: x(724),
  y: y(398),
  opacity: reveal,
})
copy.onValuesChange((v) => {
  $('.copy').textContent = v.text
  $('.copy').style.transform = `translate(${v.x}px, ${v.y}px)`
  $('.copy').style.opacity = String(v.opacity)
})
draggable('.copy', copy)

const button = launch.object('Page / Button', {
  label: types.string('Get a sample'),
  x: x(66),
  y: y(408),
  color: types.rgba({r: 0.87, g: 1, b: 0.62, a: 1}),
  opacity: reveal,
})
button.onValuesChange((v) => {
  $('.cta').textContent = v.label
  $('.cta').style.transform = `translate(${v.x}px, ${v.y}px)`
  $('.cta').style.background = v.color.toString()
  $('.cta').style.opacity = String(v.opacity)
})
draggable('.cta', button)

const badge = launch.object('Page / Badge', {
  text: types.string('New\nNº 4'),
  x: x(664),
  y: y(44),
  rotation: types.number(12, {range: [-180, 180]}),
  scale: types.number(1, {range: [0, 3], ...fine}),
  color: types.rgba({r: 0.96, g: 0.99, b: 0.93, a: 1}),
  visible: types.boolean(true),
})
badge.onValuesChange((v) => {
  const {style} = $('.badge')
  $('.badge span').textContent = v.text
  style.transform = `translate(${v.x}px, ${v.y}px) rotate(${v.rotation}deg) scale(${v.scale})`
  style.background = v.color.toString()
  style.display = v.visible ? '' : 'none'
})
draggable('.badge', badge)

const light = project.sheet('Light').object('Backdrop', {
  top: types.rgba({r: 0.02, g: 0.09, b: 0.06, a: 1}),
  bottom: types.rgba({r: 0.05, g: 0.24, b: 0.14, a: 1}),
  glow: types.rgba({r: 0.24, g: 0.56, b: 0.2, a: 0.85}),
  glowX: types.number(50, {range: [0, 100]}),
  vignette: types.number(0.6, {range: [0, 1], ...fine}),
})
light.onValuesChange((v) => {
  const {style} = $('.backdrop')
  style.setProperty('--top', v.top.toString())
  style.setProperty('--bottom', v.bottom.toString())
  style.setProperty('--glow', v.glow.toString())
  style.setProperty('--glow-x', String(v.glowX))
  style.setProperty('--vignette', String(v.vignette))
})

void addPlayback(shell, launch, {still: 5})

for (const [label, value] of [
  ['Reviewer', 'remote'],
  ['Developer', 'dev'],
] as const) {
  if (!hasVersionsServer) break
  const element = shell.addAction(label, () => {
    location.search = `mode=${value}`
  })
  element.setAttribute('aria-pressed', String(mode === value))
}

if (!hasVersionsServer) {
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
    search.set('gui', LOCAL_VERSIONS_KEY)
    location.search = String(search)
  })
}
