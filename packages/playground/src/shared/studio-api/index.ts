import {getProject, notify, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {css, shapes, shuffleIcon} from './scene'

/**
 * What a page can do to Studio from code: notifications, transactions, outline
 * folders, selection, and an extension with a toolbar button and a pane.
 */
studio.initialize()

const shell = mountDemoShell({
  studio,
  title: 'Studio API',
  description:
    'Each button runs the call written on it. The shuffle button in Studio’s own toolbar comes from an extension on this page.',
  css,
})

const project = getProject('Studio API demo')
const sheet = project.sheet('Prop room')

// Objects named "Folder / Name" are grouped. Declaring the folder first lets
// you say whether it starts closed; a declared folder can also be empty.
void project.ready.then(() => {
  sheet.declareOutlineNamespace('Shelf', {collapsed: false})
  sheet.declareOutlineNamespace('Lost and found', {collapsed: true})
})

const shelf = document.createElement('div')
shelf.className = 'shelf'
shell.frame.appendChild(shelf)

const colors = [
  '#e8846f',
  '#6fc3e8',
  '#f5d36b',
  '#9fd3a6',
  '#eaddcd',
  '#a99be0',
]
const toRgba = (hex: string) => ({
  r: parseInt(hex.slice(1, 3), 16) / 255,
  g: parseInt(hex.slice(3, 5), 16) / 255,
  b: parseInt(hex.slice(5, 7), 16) / 255,
  a: 1,
})

const objects = Object.entries(shapes).map(([name, svg], i) => {
  const object = sheet.object(
    `Shelf / ${name}`,
    {
      color: types.rgba(toRgba(colors[i % colors.length])),
      lift: types.number(0, {range: [-40, 40]}),
      turn: types.number(0, {range: [-180, 180]}),
    },
    // Without this, the outline sorts by name.
    {outlineOrder: i},
  )
  const element = document.createElement('button')
  element.className = 'item'
  element.setAttribute('aria-label', `Select ${name}`)
  element.innerHTML = svg
  shelf.appendChild(element)
  object.onValuesChange(({color, lift, turn}) => {
    element.style.color = color.toString()
    element.firstElementChild!.setAttribute(
      'style',
      `transform: translateY(${-lift}px) rotate(${turn}deg)`,
    )
  })
  element.addEventListener('click', () => studio.setSelection([object]))
  studio.onSelectionChange((selection) =>
    element.toggleAttribute(
      'data-selected',
      selection.includes(object as ISheetObject<any>),
    ),
  )
  return object
})

/** Everything set in one transaction is one step to undo. */
function shuffle() {
  studio.transaction(({set}) => {
    for (const object of objects) {
      const color = colors[Math.floor(Math.random() * colors.length)]
      set(object.props.color, toRgba(color))
      set(object.props.turn, Math.round(Math.random() * 40 - 20))
    }
  })
}

studio.extend({
  id: 'prop-room',
  toolbars: {
    global(set) {
      set([
        {
          type: 'Icon',
          title: 'Shuffle the shelf',
          svgSource: shuffleIcon,
          onClick: shuffle,
        },
      ])
      return () => {}
    },
  },
  panes: [
    {
      class: 'inventory',
      mount({node}) {
        const list = document.createElement('div')
        list.style.cssText =
          'padding: 14px 16px; font: 400 12px/22px Geist, system-ui; color: rgba(255,255,255,.93); background: #161618; min-height: 100%; box-sizing: border-box;'
        node.appendChild(list)
        const unsubscribes = objects.map((object) => {
          const row = document.createElement('div')
          list.appendChild(row)
          return object.onValuesChange(({color}) => {
            row.textContent = object.address.objectKey.replace('Shelf / ', '')
            row.style.color = color.toString()
          })
        })
        return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
      },
    },
  ],
})

let folderCollapsed = false
const calls: Array<[code: string, what: string, run: () => void]> = [
  [
    'notify.info()',
    'Say something',
    () => notify.info('Doors open at seven', 'An info notification.'),
  ],
  [
    'notify.success()',
    'Good news',
    () => notify.success('Set is ready', 'A success notification.'),
  ],
  [
    'notify.warning()',
    'Bad news',
    () => notify.warning('A prop is missing', 'A warning notification.'),
  ],
  ['studio.transaction()', 'Shuffle, in one undo step', shuffle],
  [
    'studio.setSelection()',
    'Select a random prop',
    () =>
      studio.setSelection([
        objects[Math.floor(Math.random() * objects.length)],
      ]),
  ],
  ['studio.createPane()', 'Open the inventory', openInventory],
  [
    'setOutlineNamespaceCollapsed()',
    'Fold or unfold Shelf',
    () => {
      folderCollapsed = !folderCollapsed
      sheet.setOutlineNamespaceCollapsed('Shelf', folderCollapsed)
    },
  ],
]

function openInventory() {
  studio.createPane('inventory')
}

const list = document.createElement('div')
list.className = 'calls pg-card'
shell.frame.appendChild(list)
for (const [code, what, run] of calls) {
  const button = document.createElement('button')
  button.className = 'call pg-focus'
  button.innerHTML = `<span>${what}</span><code>${code}</code>`
  button.addEventListener('click', run)
  list.appendChild(button)
}
