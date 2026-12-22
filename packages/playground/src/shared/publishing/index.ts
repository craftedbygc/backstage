import {getProject, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {dragToMove} from '../../kit/dragProp'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {addPlayback} from '../../kit/playback'
import {countChanges, renderJson} from './jsonView'
import {css, markup, SPREAD} from './scene'
import savedState from './state.json'

/**
 * Publishing through the Backstage dev server, and what Studio does when the
 * saved file and the browser disagree.
 *
 * The playground's Vite config runs `backstageDevServer()`, and
 * `backstage.config.json` maps this project to `./state.json`, so Publish
 * rewrites that file (revert it with git when you're done).
 *
 * `?newer` loads a copy of the file with a new revision, as if a teammate had
 * published since your last visit. Studio then asks which side to keep.
 */
const PROJECT_ID = 'Publishing'
const isNewer = new URLSearchParams(location.search).has('newer')

function teammatesState() {
  const state = structuredClone(savedState) as any
  Object.assign(state.sheetsById.Cover.staticOverrides.byObject, {
    Masthead: {colour: {r: 0.07, g: 0.05, b: 0.06, a: 1}},
    Sticker: {x: 150, y: 640, rotation: -14, text: 'Sold out twice'},
  })
  state.revisionHistory = [`teammate-${Date.now().toString(36)}`]
  return state
}
const state = isNewer ? teammatesState() : savedState

studio.initialize(demoStudio(PROJECT_ID, httpVersionsProvider))
const project = getProject(PROJECT_ID, {state})
const sheet = project.sheet('Cover')

const shell = mountDemoShell({
  studio,
  title: 'Publishing',
  description: isNewer
    ? 'This load brought in a newer file. If this browser already had its own copy, Studio asks whose to keep.'
    : !import.meta.env.DEV
    ? 'Publishing needs a dev server, so run this one locally with <code>yarn playground</code>. Loading a newer file works here too.'
    : 'Drag anything on the cover, then press <strong>Publish</strong> in the toolbar. Studio writes <code>state.json</code> in this demo’s folder.',
  css,
  breakout: 0.35,
})
const {element: frame, scale} = shell.addFrame(SPREAD.width, SPREAD.height)
frame.innerHTML = markup
const $ = (selector: string) => frame.querySelector<HTMLElement>(selector)!

type Sheets = Record<string, any>
/** What the file says now, and what Publish would make it say. */
let onDisk: Sheets = state.sheetsById
let next: Sheets | undefined

function show() {
  if (!next) return
  renderJson($('.editor pre'), next, onDisk)
  const changes = countChanges(next, onDisk)
  const footer = $('.editor footer')
  footer.toggleAttribute('data-changed', changes > 0)
  footer.textContent = changes
    ? `${changes} ${
        changes === 1 ? 'value differs' : 'values differ'
      } from the file`
    : 'Matches the file'
}

/**
 * Reads the file Publish would write: only props that differ from their
 * defaults. Each call adds a revision to the project's history, so wait until
 * an edit is over.
 */
function readFile() {
  if (!project.isReady) return
  next = studio.createContentOfSaveFile(PROJECT_ID).sheetsById as Sheets
  show()
}

/** Shows a drag in the JSON as it happens, then reads the real thing. */
const seen = new Map<string, string>()
let timer = 0
function follow(name: string, {reveal: _, ...values}: Record<string, any>) {
  const key = JSON.stringify(values)
  if (seen.get(name) === key) return
  const isFirst = !seen.has(name)
  seen.set(name, key)
  clearTimeout(timer)
  timer = window.setTimeout(readFile, 200)
  const objects = next?.Cover?.staticOverrides?.byObject
  if (isFirst || !objects) return
  objects[name] = {...objects[name], x: values.x, y: values.y}
  show()
}
const place = {
  x: types.number(0, {range: [-200, 900], nudgeMultiplier: 1}),
  y: types.number(0, {range: [-200, 1100], nudgeMultiplier: 1}),
  rotation: types.number(0, {range: [-180, 180], nudgeMultiplier: 1}),
}
const at = (x: number, y: number, rotation = 0) => ({
  x: {...place.x, default: x},
  y: {...place.y, default: y},
  rotation: {...place.rotation, default: rotation},
})
// `reveal` belongs to the sequence, so dragging never touches a keyframe.
const reveal = types.number(1, {range: [0, 1], nudgeMultiplier: 0.01})

/** Shared by everything on the cover: where it is, and that it can be dragged. */
function addItem(
  object: ISheetObject<any>,
  selector: string,
  apply?: (element: HTMLElement, values: any) => void,
) {
  const element = $(selector)
  object.onValuesChange((v) => {
    element.style.transform = `translate(${v.x}px, ${v.y}px) rotate(${v.rotation}deg)`
    element.style.setProperty('--reveal', String(v.reveal))
    apply?.(element, v)
    follow(object.address.objectKey, v)
  })
  dragToMove({
    element,
    studio,
    object,
    get: () => ({x: object.value.x, y: object.value.y}),
    pointer: object.props,
    scale,
  })
}

const magazine = sheet.object('Magazine', {
  turn: types.number(0, {range: [-90, 90], nudgeMultiplier: 0.5}),
  tilt: types.number(0, {range: [-90, 90], nudgeMultiplier: 0.5}),
  size: types.number(1, {range: [0.5, 1.5], nudgeMultiplier: 0.01}),
})
magazine.onValuesChange((v) => {
  $(
    '.magazine',
  ).style.transform = `scale(${v.size}) rotateX(${v.tilt}deg) rotateY(${v.turn}deg)`
})

addItem(
  sheet.object('Masthead', {
    ...at(-8, 74),
    size: types.number(400, {range: [100, 600], nudgeMultiplier: 1}),
    colour: types.rgba({r: 1, g: 0.965, b: 0.918, a: 1}),
    reveal,
  }),
  '.masthead',
  (element, v) => {
    element.style.setProperty('--size', String(v.size))
    element.style.setProperty('--color', v.colour.toString())
  },
)
addItem(
  sheet.object('Orb', {
    ...at(350, 490),
    size: types.number(1, {range: [0, 2], nudgeMultiplier: 0.01}),
    reveal,
  }),
  '.orb',
  (element, v) => (element.style.scale = String(v.size * v.reveal)),
)
addItem(
  sheet.object('Lead story', {
    ...at(36, 830),
    headline: types.string('The quiet internet'),
    reveal,
  }),
  '.lead',
  (element, v) => (element.firstElementChild!.textContent = v.headline),
)
addItem(sheet.object('Stories', {...at(32, 26), reveal}), '.list')
addItem(sheet.object('Barcode', {...at(490, 846), reveal}), '.barcode')
addItem(
  sheet.object('Sticker', {
    ...at(566, 640),
    size: types.number(190, {range: [80, 400], nudgeMultiplier: 1}),
    text: types.string('Free map inside'),
    colour: types.rgba({r: 0.863, g: 1, b: 0.27, a: 1}),
    reveal,
  }),
  '.sticker',
  (element, v) => {
    element.style.setProperty('--size', String(v.size))
    element.style.setProperty('--color', v.colour.toString())
    // It lands from above the page.
    element.style.scale = String(3 - 2 * v.reveal)
    element.style.opacity = String(Math.min(v.reveal * 2.5, 1))
    element.querySelector('b')!.textContent = v.text
  },
)

void project.ready.then(readFile)

// Publish writes the file without reloading the page, so look for its new
// revision to compare with.
if (import.meta.env.DEV && !isNewer) {
  let revision = savedState.revisionHistory[0]
  setInterval(async () => {
    if (!next || countChanges(next, onDisk) === 0) return
    const response = await fetch(new URL('state.json', location.href))
    const file = await response.json()
    if (file.revisionHistory[0] === revision) return
    revision = file.revisionHistory[0]
    onDisk = file.sheetsById
    show()
  }, 1000)
}

shell.addAction(
  isNewer ? 'Load the real file' : 'Load a teammate’s newer file',
  () => {
    location.search = isNewer ? '' : 'newer'
  },
)
void addPlayback(shell, sheet)

// For poking at from the console.
Object.assign(window, {publishDemo: {studio, sheet}})
