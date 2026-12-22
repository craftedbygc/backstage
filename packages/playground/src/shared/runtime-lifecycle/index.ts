import {getProject, types} from '@unseenco/backstage'
import type {ISheet} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {css, props} from './scene'

/**
 * The runtime list and unload APIs:
 * - `project.getSheets()` and `sheet.getObjects()` list what is loaded
 * - `sheet.detachObject(key)` removes one object
 * - `project.unloadSheet(id)` and `project.unloadSheets()` remove sheets
 *
 * Unloading only affects the running page. Load the sheet or object again and
 * it has the values Studio last gave it.
 */
studio.initialize()

const project = getProject('Runtime lifecycle demo')

const acts = {
  Forest: ['Moon', 'Pine', 'Oak'],
  Harbour: ['Sun', 'Lighthouse', 'Boat'],
} as const
type Act = keyof typeof acts

const shell = mountDemoShell({
  studio,
  title: 'Runtime lifecycle',
  description:
    'Each scene is a sheet. Move the boat in Studio, unload Harbour, then load it again: the outline follows, and the boat is where you left it.',
  css,
})

const findSheet = (act: Act): ISheet | undefined =>
  project.getSheets().find((sheet) => sheet.address.sheetId === act)

const findObject = (act: Act, key: string) =>
  findSheet(act)
    ?.getObjects()
    .find((object) => object.address.objectKey === key)

function loadObject(act: Act, key: string) {
  const {x, y, color} = props[key]
  const object = project.sheet(act).object(key, {
    x: types.number(x, {range: [0, 450]}),
    y: types.number(y, {range: [0, 300]}),
    scale: types.number(1, {range: [0.2, 3]}),
    color: types.rgba(color),
  })

  const element = document.createElement('div')
  element.className = 'prop'
  element.dataset.key = key
  element.innerHTML = props[key].svg
  scenes[act].set.appendChild(element)

  object.onValuesChange((v) => {
    element.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`
    element.style.color = v.color.toString()
  })
  element.addEventListener('click', () => studio.setSelection([object]))
}

function removeElements(act: Act, key?: string) {
  scenes[act].set
    .querySelectorAll(key ? `[data-key='${key}']` : '.prop')
    .forEach((element) => element.remove())
}

function toggleObject(act: Act, key: string) {
  if (findObject(act, key)) {
    findSheet(act)!.detachObject(key)
    removeElements(act, key)
  } else {
    loadObject(act, key)
  }
  render()
}

function loadAct(act: Act) {
  acts[act].forEach((key) => {
    if (!findObject(act, key)) loadObject(act, key)
  })
}

function toggleAct(act: Act) {
  if (findSheet(act)) {
    project.unloadSheet(act)
    removeElements(act)
  } else {
    loadAct(act)
  }
  render()
}

const button = (parent: HTMLElement, onClick: () => void) => {
  const element = document.createElement('button')
  element.className = 'pg-btn'
  element.addEventListener('click', onClick)
  parent.appendChild(element)
  return element
}

const scenes = Object.fromEntries(
  (Object.keys(acts) as Act[]).map((act, i) => {
    const card = document.createElement('section')
    card.className = 'act'
    card.dataset.act = act
    card.style.left = `${i * 480}px`
    card.innerHTML = `<div class="set"></div><p class="struck">Sheet unloaded</p><footer></footer>`
    shell.frame.appendChild(card)
    const footer = card.querySelector('footer')!
    return [
      act,
      {
        card,
        set: card.querySelector<HTMLElement>('.set')!,
        objects: acts[act].map((key) => ({
          key,
          button: button(footer, () => toggleObject(act, key)),
        })),
        toggle: button(footer, () => toggleAct(act)),
      },
    ]
  }),
) as Record<
  Act,
  {
    card: HTMLElement
    set: HTMLElement
    objects: Array<{key: string; button: HTMLButtonElement}>
    toggle: HTMLButtonElement
  }
>

const unloadAll = shell.addAction('Unload all sheets', () => {
  project.unloadSheets()
  ;(Object.keys(acts) as Act[]).forEach((act) => removeElements(act))
  render()
})

/** Draws the controls from what the project says is loaded. */
function render() {
  for (const act of Object.keys(acts) as Act[]) {
    const {card, objects, toggle} = scenes[act]
    const loaded = !!findSheet(act)
    card.toggleAttribute('data-loaded', loaded)
    toggle.textContent = loaded ? `Unload ${act}` : `Load ${act}`
    objects.forEach(({key, button}) => {
      button.textContent = key
      button.setAttribute('aria-pressed', String(!!findObject(act, key)))
    })
  }
  unloadAll.disabled = project.getSheets().length === 0
}

void project.ready.then(() => {
  loadAct('Forest')
  loadAct('Harbour')
  render()
})
