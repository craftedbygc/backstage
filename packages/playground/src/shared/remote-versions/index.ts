import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {dragToMove} from '../../kit/dragProp'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup, shapes} from './scene'
import state from './state.json'

/**
 * Remote versions against the playground's in-memory versions server
 * (`devEnv/versionsServerPlugin.ts`, mounted at `/__versions/v1`).
 *
 * Opens as a review site (`remote` mode): people save named versions. With
 * `?mode=dev` it is the developer's side, which adds Merge…; merging with
 * "Apply & save to project" writes `./state.json` through the dev server
 * (revert it with git).
 *
 * Studio asks for the site's access key the first time. `?gui=<key>` passes it
 * in the URL; Studio stores it and strips it from the address bar.
 *
 * Set VITE_BACKSTAGE_VERSIONS_ENDPOINT (and VITE_BACKSTAGE_VERSIONS_SITE) to
 * use another server, e.g. the Cloudflare Worker under `wrangler dev`:
 * http://127.0.0.1:8787/v1.
 */

// The playground's demo key. A real app never puts a key in its code.
const DEMO_KEY = 'bs_site_playground_demokeydemokeydemokeydemokey0000'

const mode =
  new URLSearchParams(location.search).get('mode') === 'dev' ? 'dev' : 'remote'
const externalEndpoint: string | undefined =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_ENDPOINT || undefined
const endpoint = externalEndpoint ?? `${location.origin}/__versions/v1`
const site: string =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_SITE || 'playground'

studio.initialize({
  remoteVersions: {mode, provider: httpVersionsProvider({endpoint, site})},
})

const shell = mountDemoShell({
  studio,
  title: 'Remote versions',
  description:
    !import.meta.env.DEV && !externalEndpoint
      ? 'This one needs a versions server, so run it locally with <code>yarn playground</code>.'
      : mode === 'dev'
      ? 'The developer’s side. Open <strong>Versions</strong> to preview what reviewers saved, or merge it into your state.'
      : 'The reviewer’s side. Rearrange the postcard, then press <strong>Save version</strong> in the toolbar.',
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!

// Several objects, sheets, folders and prop types, so a merge has something to
// compare.
const project = getProject('Remote versions demo', {state})
const postcard = project.sheet('Postcard')

const headline = postcard.object('Headline', {
  text: types.string('Greetings'),
  x: types.number(40, {range: [0, 560]}),
  y: types.number(292, {range: [0, 380]}),
  size: types.number(46, {range: [12, 90]}),
  color: types.rgba({r: 1, g: 0.98, b: 0.94, a: 1}),
})
headline.onValuesChange((v) => {
  const element = $('.headline')
  element.textContent = v.text
  element.style.transform = `translate(${v.x}px, ${v.y}px)`
  element.style.fontSize = `${v.size}px`
  element.style.color = v.color.toString()
})
dragToMove({
  element: $('.headline'),
  studio,
  object: headline,
  get: () => headline.value,
  pointer: headline.props,
  scale: () => shell.scale,
})

for (const {name, svg, x, y, color} of shapes) {
  const element = document.createElement('div')
  element.className = 'shape'
  element.innerHTML = svg
  $('.shapes').appendChild(element)

  const object = postcard.object(`Scenery / ${name}`, {
    x: types.number(x, {range: [-60, 620]}),
    y: types.number(y, {range: [-60, 380]}),
    scale: types.number(1, {range: [0.2, 3]}),
    rotation: types.number(0, {range: [-180, 180]}),
    visible: types.boolean(true),
    color: types.rgba(color),
  })
  object.onValuesChange((v) => {
    element.style.transform = `translate(${v.x}px, ${v.y}px) rotate(${v.rotation}deg) scale(${v.scale})`
    element.style.color = v.color.toString()
    element.style.display = v.visible ? '' : 'none'
  })
  dragToMove({
    element,
    studio,
    object,
    get: () => object.value,
    pointer: object.props,
    scale: () => shell.scale,
  })
}

const light = project.sheet('Light').object('Sky', {
  top: types.rgba({r: 0.17, g: 0.27, b: 0.47, a: 1}),
  horizon: types.rgba({r: 0.95, g: 0.67, b: 0.51, a: 1}),
  vignette: types.number(0.25, {range: [0, 1]}),
})
light.onValuesChange((v) => {
  const element = $('.postcard')
  element.style.setProperty('--sky-top', v.top.toString())
  element.style.setProperty('--sky-horizon', v.horizon.toString())
  element.style.setProperty('--vignette', String(v.vignette))
})

for (const [label, value] of [
  ['Reviewer', 'remote'],
  ['Developer', 'dev'],
] as const) {
  const button = shell.addAction(label, () => {
    location.search = value === 'dev' ? 'mode=dev' : ''
  })
  button.setAttribute('aria-pressed', String(mode === value))
}

if (externalEndpoint) {
  $(
    '.key p',
  ).innerHTML = `Server: <code>${endpoint}</code><br />Site: <code>${site}</code><br /><br />Enter that site’s access key when Studio asks.`
  $('.key .buttons').remove()
} else {
  $('.key code').textContent = DEMO_KEY
  $('.copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(DEMO_KEY)
    $('.copy').textContent = 'Copied'
    setTimeout(() => ($('.copy').textContent = 'Copy key'), 1500)
  })
  $('.use').addEventListener('click', () => {
    const search = new URLSearchParams(location.search)
    search.set('gui', DEMO_KEY)
    location.search = String(search)
  })
}

// For poking at from the console.
Object.assign(window, {remoteVersionsDemo: {studio, headline}})
