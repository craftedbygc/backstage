import {getProject, types} from '@unseenco/backstage'
import type {ISheet} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {createFullscreenShader, fitCanvas, loop} from '../../kit/gl'
import {prefersReducedMotion} from '../../kit/playback'
import {num, setVars} from '../../kit/props'
import {loadPool} from './pool'
import {liquid, MAX_DROPLETS} from './liquid.glsl'
import {css, droplets, markup} from './scene'
import type {SheetId} from './scene'
import state from './state.json'

/**
 * The runtime list and unload APIs, on a pool of liquid metal:
 * - `project.getSheets()` and `sheet.getObjects()` list what is loaded
 * - `sheet.detachObject(key)` removes one droplet
 * - `project.unloadSheet(id)` and `project.unloadSheets()` remove whole sheets
 *
 * Unloading only affects the running page. Load the sheet or the object again
 * and it has the values and keyframes Studio last gave it.
 */
studio.initialize(demoStudio('Runtime lifecycle', httpVersionsProvider))

const project = getProject('Runtime lifecycle', {state})
const sheetIds = Object.keys(droplets) as SheetId[]

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Runtime lifecycle',
  description:
    'Mercury and Ember are sheets, their droplets are objects. Change one, unload it, then load it again: it comes back as you left it.',
  markup,
  css,
  breakout: 0.12,
})

const findSheet = (id: SheetId): ISheet | undefined =>
  project.getSheets().find((sheet) => sheet.address.sheetId === id)

const findObject = (id: SheetId, key: string) =>
  findSheet(id)
    ?.getObjects()
    .find((object) => object.address.objectKey === key)

/* What the shader draws. It outlives the objects, so a droplet can sink away. */
const drawn = sheetIds.flatMap((id) =>
  Object.entries(droplets[id]).map(([key, values]) => ({
    id,
    key,
    values: {...values, stretch: {x: 1, y: 1, z: 1}},
    presence: 0,
    stop: () => {},
  })),
)

const calls = shell.stage.querySelector('.calls')!
function log(call: string) {
  const line = document.createElement('li')
  line.textContent = call
  calls.appendChild(line)
  while (calls.children.length > 5) calls.firstChild!.remove()
}

function loadObject(id: SheetId, key: string) {
  const start = droplets[id][key]
  const object = project.sheet(id).object(key, {
    x: num(start.x, -4, 4),
    y: num(start.y, -2, 2),
    z: num(start.z, -2, 2),
    size: num(start.size, 0.05, 1.5),
    stretch: types.compound({
      x: num(1, 0.3, 3),
      y: num(1, 0.3, 3),
      z: num(1, 0.3, 3),
    }),
    color: types.rgba(start.color),
    glow: num(start.glow, 0, 2),
  })
  const droplet = drawn.find((d) => d.id === id && d.key === key)!
  droplet.stop = object.onValuesChange((values) => {
    droplet.values = values
    setVars(shell.stage, {[`--${id}-${key}`]: values.color})
  })
}

/** Stops listening to objects that are about to go. */
const release = (id?: SheetId, key?: string) =>
  drawn
    .filter((d) => (!id || d.id === id) && (!key || d.key === key))
    .forEach((d) => d.stop())

const play = (id: SheetId) =>
  void findSheet(id)?.sequence.play({iterationCount: Infinity})

function loadSheet(id: SheetId) {
  log(`project.sheet('${id}')`)
  Object.keys(droplets[id]).forEach((key) => {
    if (!findObject(id, key)) loadObject(id, key)
  })
  if (!prefersReducedMotion) play(id)
}

function toggleSheet(id: SheetId) {
  if (findSheet(id)) {
    release(id)
    project.unloadSheet(id)
    log(`project.unloadSheet('${id}')`)
  } else {
    loadSheet(id)
  }
  render()
}

function toggleObject(id: SheetId, key: string) {
  if (findObject(id, key)) {
    release(id, key)
    findSheet(id)!.detachObject(key)
    log(`sheet.detachObject('${key}')`)
  } else {
    const wasLoaded = !!findSheet(id)
    loadObject(id, key)
    log(`sheet.object('${key}', …)`)
    if (!wasLoaded && !prefersReducedMotion) play(id)
  }
  render()
}

const controls = sheetIds.map((id) => {
  const element = document.createElement('section')
  element.className = 'sheet'
  element.innerHTML = `<h2><span>${id}</span><button class="pg-btn"></button></h2><div class="drops"></div>`
  shell.stage.querySelector('.sheets')!.appendChild(element)

  const toggle = element.querySelector('button')!
  toggle.addEventListener('click', () => toggleSheet(id))
  const buttons = Object.keys(droplets[id]).map((key) => {
    const button = document.createElement('button')
    button.textContent = key
    button.style.setProperty('--drop', `var(--${id}-${key})`)
    button.addEventListener('click', () => toggleObject(id, key))
    element.querySelector('.drops')!.appendChild(button)
    return {key, button}
  })
  return {id, element, toggle, buttons}
})

const unloadAll = shell.addAction('Unload all', () => {
  release()
  project.unloadSheets()
  log('project.unloadSheets()')
  // That took the pool's own sheet too. It comes back with the values it had.
  poolUniforms = loadPool(project, shell)
  render()
})

/** Draws the controls from what the project says is loaded. */
function render() {
  for (const {id, element, toggle, buttons} of controls) {
    const loaded = !!findSheet(id)
    element.toggleAttribute('data-loaded', loaded)
    toggle.textContent = loaded ? 'Unload' : 'Load'
    toggle.setAttribute('aria-label', `${toggle.textContent} ${id}`)
    buttons.forEach(({key, button}) =>
      button.setAttribute('aria-pressed', String(!!findObject(id, key))),
    )
  }
  unloadAll.disabled = !sheetIds.some(findSheet)
}

/** Screen pixels per unit, so the pool always spans the free area. */
const view = () => {
  const {x, y, width, height} = shell.freeArea()
  return {
    x: x + width / 2,
    y: y + height * 0.42,
    scale: Math.min(width / 6.4, height / 3.3),
  }
}

canvas.addEventListener('click', (event) => {
  const {x, y, scale} = view()
  const hit = drawn
    .map((droplet) => {
      const {values} = droplet
      const dx = (event.clientX - x) / scale - values.x
      const dy = (y - event.clientY) / scale - values.y
      return {droplet, distance: Math.hypot(dx, dy) - values.size}
    })
    .filter(({distance}) => distance < 0.05)
    .sort((a, b) => a.distance - b.distance)[0]
  const object = hit && findObject(hit.droplet.id, hit.droplet.key)
  studio.setSelection(object ? [object] : [])
})

const {draw} = createFullscreenShader(canvas, liquid)

let poolUniforms: ReturnType<typeof loadPool>

void project.ready.then(() => {
  sheetIds.forEach(loadSheet)
  // After Mercury, because Studio opens on the first sheet it finds.
  poolUniforms = loadPool(project, shell)
  render()

  loop((seconds, delta) => {
    const ratio = fitCanvas(canvas, 1 / Math.min(devicePixelRatio, 2))
    const drops: number[] = []
    const tints: number[] = []
    const stretches: number[] = []
    for (const droplet of drawn.slice(0, MAX_DROPLETS)) {
      const {values: v, id, key} = droplet
      const target = findObject(id, key) ? 1 : 0
      droplet.presence = prefersReducedMotion
        ? target
        : droplet.presence +
          (target - droplet.presence) * (1 - Math.exp(-delta * 2.4))
      // Unloaded droplets sink through the floor and come back up from it.
      const sunk = (1 - droplet.presence) * 2.6
      drops.push(
        v.x,
        v.y - sunk,
        v.z,
        v.size - (droplet.presence < 0.02 ? 9 : 0),
      )
      tints.push(v.color.r, v.color.g, v.color.b, v.glow)
      stretches.push(v.stretch.x, v.stretch.y, v.stretch.z)
    }
    const {x, y, scale} = view()
    const now = prefersReducedMotion ? 0 : seconds
    draw({
      ...poolUniforms(now, delta),
      uCentre: [x * ratio, canvas.height - y * ratio],
      uScale: scale * ratio,
      uTime: now,
      uDrop: drops,
      uTint: tints,
      uStretch: stretches,
    })
  })
})
