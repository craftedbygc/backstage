import {getProject, notify, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {
  css,
  inks,
  layout,
  mapIcon,
  paletteIcon,
  resizeIcon,
  shapeNames,
  shuffleIcon,
  tileSvg,
} from './scene'
import type {Shape} from './scene'
import state from './state.json'

/**
 * What a page can do to Studio from code: notifications, transactions, outline
 * folders, selection, and an extension with toolbar buttons and two panes: one
 * built with Studio's look, one with this page's own CSS and Studio's prop rows.
 */
const PROJECT_ID = 'Studio API'
studio.initialize(demoStudio(PROJECT_ID, httpVersionsProvider))

const shell = mountDemoShell({
  studio,
  title: 'Studio API',
  description:
    'Each button runs the call written on it. Click a tile to select it: Details then has buttons for it, added by this page. The shuffle, map and colour buttons in Studio’s own toolbar come from an extension on this page. Open both panes, then dock the panels to see them as tabs.',
  css,
  backdrop: '<div class="tiles"></div>',
  markup: '<h1 class="title"></h1>',
})

const project = getProject(PROJECT_ID, {state})
const sheet = project.sheet('Pattern')

// Objects named "Folder / Name" are grouped. Declaring the folder first lets
// you say whether it starts closed; a declared folder can also be empty.
void project.ready.then(() => {
  sheet.declareOutlineNamespace('Tiles', {collapsed: false})
  sheet.declareOutlineNamespace('Drafts', {collapsed: true})
})

const toRgba = (hex: string) => ({
  r: parseInt(hex.slice(1, 3), 16) / 255,
  g: parseInt(hex.slice(3, 5), 16) / 255,
  b: parseInt(hex.slice(5, 7), 16) / 255,
  a: 1,
})
const pick = <T>(list: ReadonlyArray<T>) =>
  list[Math.floor(Math.random() * list.length)]

const COLUMNS = 7
const redraws: Array<() => void> = []
const grid = shell.page.querySelector('.tiles')!
const shapeOptions = Object.fromEntries(
  shapeNames.map((name) => [name, name]),
) as Record<Shape, Shape>

// The wall as a whole. Every tile is an object of its own; these are the
// things they share.
const layout_ = sheet.object('Wall / Layout', {
  gap: num(0, 0, 60, 'gap px'),
  padding: num(0, 0, 160, 'padding px'),
  roundness: num(0, 0, 50, 'roundness %'),
})
const background = sheet.object('Wall / Background', {
  color: colour('#0a0a0a'),
  color2: colour('#3a1a8a', 1, 'gradient to'),
  gradient: num(0, 0, 1, 'gradient amount'),
  angle: num(160, -180, 360, 'gradient angle °'),
})
const selection = sheet.object('Wall / Selection', {
  color: colour('#ffffff'),
  width: num(6, 0, 30, 'width px'),
})
const motion = sheet.object('Wall / Motion', {
  spin: num(0, -360, 360, 'spin °/s'),
  pulse: num(0, 0, 0.6),
  pulseSpeed: num(1, 0.1, 6, 'pulse speed'),
})
// Empty until it is given words.
const title = sheet.object(
  'Wall / Title',
  textProps({
    text: '',
    color: '#f2f0ea',
    weight: 700,
    tracking: -0.04,
    leading: 1,
  }),
)
// What the shuffle button draws from. Switch the palette to custom for your own.
const shuffler = sheet.object('Shuffle', {
  palette: types.stringLiteral('random', {
    random: 'Random set',
    custom: 'Custom',
  }),
  custom: types.compound({
    a: colour('#efe8da'),
    b: colour('#141312'),
    c: colour('#ff4420'),
    d: colour('#ffb4c8'),
  }),
  shapes: types.number(5, {range: [1, shapeNames.length], nudgeMultiplier: 1}),
  turns: types.boolean(false, {label: 'also turn tiles'}),
})

type Tile = {
  name: string
  object: ISheetObject<ReturnType<typeof tileProps>>
  tile: HTMLElement
  area: string
  order: number
}
const tileProps = () => ({
  shape: types.stringLiteral<Record<Shape, Shape>>('quarter', shapeOptions),
  ground: types.rgba(toRgba(inks[0][0])),
  ink: types.rgba(toRgba(inks[0][1])),
  turn: types.number(0, {range: [-720, 720], nudgeMultiplier: 15}),
  scale: num(1, 0.1, 1.6, 'size ×'),
  mirror: types.boolean(false),
  opacity: num(1, 0, 1),
})

const tiles: Tile[] = layout.map(({name, column, row, size}, i) => {
  const object = sheet.object(
    `Tiles / ${name}`,
    tileProps(),
    // Row by row, as they are on the page. Otherwise the outline sorts by name.
    {outlineOrder: i},
  )

  const cell = document.createElement('button')
  cell.className = 'cell'
  const area = `${row} / ${column} / span ${size} / span ${size}`
  cell.style.gridArea = area
  cell.setAttribute('aria-label', `Select tile ${name}`)
  const tile = document.createElement('div')
  tile.className = 'tile'
  cell.appendChild(tile)
  grid.appendChild(cell)

  let shape: Shape | undefined
  const draw = () => {
    const v = object.value
    if (v.shape !== shape) tile.innerHTML = tileSvg((shape = v.shape))
    tile.style.setProperty('--ground', v.ground.toString())
    tile.style.setProperty('--ink', v.ink.toString())
    tile.style.opacity = v.opacity === 1 ? '' : String(v.opacity)
    // Spin and pulse come from the wall's motion, on top of the tile's own.
    const {spin, pulse, pulseSpeed} = motion.value
    const seconds = performance.now() / 1000
    const turn = v.turn + spin * seconds
    const beat =
      pulse *
      (0.5 +
        0.5 * Math.sin(seconds * pulseSpeed * 6.283 - (column + row) * 0.6))
    // A turning tile shrinks just enough to keep its corners inside the cell.
    const angle = (turn * Math.PI) / 180
    const fit = 1 / (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)))
    const size = fit * v.scale * (1 - beat)
    tile.style.transform = `rotate(${turn}deg) scale(${
      v.mirror ? -size : size
    }, ${size})`
  }
  object.onValuesChange(draw)
  redraws.push(draw)
  cell.addEventListener('click', () => studio.setSelection([object]))
  studio.onSelectionChange((selection) =>
    cell.toggleAttribute(
      'data-selected',
      selection.includes(object as ISheetObject<any>),
    ),
  )
  return {name, object, tile, area, order: column + row}
})

layout_.onValuesChange((v) =>
  setVars(shell.page, {
    '--gap': `${v.gap}px`,
    '--wall-pad': `${v.padding}px`,
    '--roundness': v.roundness,
  }),
)
background.onValuesChange((v) => {
  const end =
    v.gradient > 0
      ? `color-mix(in oklab, ${v.color}, ${v.color2} ${+(
          v.gradient * 100
        ).toFixed(1)}%)`
      : String(v.color)
  shell.root.style.background = `linear-gradient(${v.angle}deg, ${v.color}, ${end})`
  shell.root.style.setProperty('--wall', String(v.color))
})
selection.onValuesChange((v) =>
  setVars(shell.root, {'--select': v.color, '--select-width': `${v.width}px`}),
)
title.onValuesChange((v) =>
  applyText(shell.root.querySelector<HTMLElement>('.title')!, v),
)
// Time only runs on the wall while it is asked to.
let frame = 0
const tick = () => {
  redraws.forEach((draw) => draw())
  frame = requestAnimationFrame(tick)
}
motion.onValuesChange((v) => {
  cancelAnimationFrame(frame)
  if ((v.spin !== 0 || v.pulse > 0) && !prefersReducedMotion) tick()
  else redraws.forEach((draw) => draw())
})
addGrade(shell, sheet)

function shuffle() {
  const {palette, custom} = shuffler.value
  shuffleWith(
    palette === 'custom'
      ? [custom.a, custom.b, custom.c, custom.d].map((c) => ({...c, a: 1}))
      : pick(inks).map(toRgba),
  )
}

/** Everything set in one transaction is one step to undo. */
function shuffleWith(colours: Array<ReturnType<typeof toRgba>>) {
  const {shapes: count, turns} = shuffler.value
  // A few colours and a few shapes, or it reads as noise.
  const cut = [...shapeNames]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.round(count))
  studio.transaction(({set}) => {
    for (const {object} of tiles) {
      const ground = pick(colours)
      const ink = pick(colours.filter((color) => color !== ground))
      set(object.props.shape, pick(cut))
      set(object.props.ground, ground)
      set(object.props.ink, ink)
      if (turns) set(object.props.turn, pick([0, 90, 180, 270]))
    }
  })
  if (prefersReducedMotion) return
  tiles.forEach(({tile, order}) =>
    tile.animate([{scale: 0.72}, {scale: 1}], {
      duration: 420,
      delay: order * 24,
      easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)',
      fill: 'backwards',
    }),
  )
}

studio.extend({
  id: 'pattern-tools',
  toolbars: {
    global(set) {
      set([
        {
          type: 'Icon',
          title: 'Shuffle the pattern',
          svgSource: shuffleIcon,
          onClick: shuffle,
        },
        // Each opens and closes a pane below, with its icon and title.
        {type: 'Pane', pane: 'pattern-map'},
        {type: 'Pane', pane: 'shuffler'},
      ])
      return () => {}
    },
  },
  panes: [
    {
      class: 'pattern-map',
      title: 'Pattern map',
      icon: mapIcon,
      defaultSize: {width: 300, height: 'auto'},
      // A pane is an empty node. This one is a live, clickable map of the grid.
      mount({node}) {
        const map = document.createElement('div')
        map.style.cssText = `display: grid; grid-template-columns: repeat(${COLUMNS}, 1fr); padding: 14px; align-content: start;`
        node.appendChild(map)
        const unsubscribes = tiles.map(({name, object, area}) => {
          const button = document.createElement('button')
          button.style.cssText =
            'all: unset; aspect-ratio: 1; cursor: pointer; overflow: hidden;'
          button.style.gridArea = area
          button.title = name
          button.addEventListener('click', () => studio.setSelection([object]))
          map.appendChild(button)
          return object.onValuesChange((v) => {
            if (button.dataset.shape !== v.shape) {
              button.dataset.shape = v.shape
              button.innerHTML = tileSvg(v.shape)
            }
            button.style.background = v.ground.toString()
            button.style.color = v.ink.toString()
            button.style.rotate = `${Math.round(v.turn / 90) * 90}deg`
          })
        })
        return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
      },
    },
    {
      class: 'shuffler',
      title: 'Shuffler',
      icon: paletteIcon,
      defaultSize: {width: 300, height: 'auto'},
      defaultPosition: 'right',
      // In the page's DOM, so the classes in this page's own CSS work.
      styles: 'page',
      mount({node}) {
        const root = document.createElement('div')
        root.className = 'shuffler'
        const sets = document.createElement('div')
        sets.className = 'sets'
        inks.forEach((set, i) => {
          const button = document.createElement('button')
          button.className = 'set'
          button.setAttribute('aria-label', `Shuffle with colour set ${i + 1}`)
          button.innerHTML = set
            .map((ink) => `<span style="background: ${ink}"></span>`)
            .join('')
          button.addEventListener('click', () => shuffleWith(set.map(toRgba)))
          sets.appendChild(button)
        })
        const go = document.createElement('button')
        go.className = 'go'
        go.textContent = 'Shuffle'
        go.addEventListener('click', shuffle)

        // Studio's own rows for this object's props, as Details shows them.
        const rows = document.createElement('div')
        const {palette, shapes: count, turns} = shuffler.props
        const removers = [palette, count, turns].map((prop) => {
          const row = document.createElement('div')
          rows.appendChild(row)
          return studio.ui.renderProp(prop, row)
        })
        root.append(sets, rows, go)
        node.appendChild(root)
        return () => removers.forEach((remove) => remove())
      },
    },
  ],
})

// Buttons in the Details pane, for every tile: two under the props they change,
// two at the bottom. Reset is one undo step, and so is the resize: a scrub plays
// it, then keeps only where it ended.
studio.addDetailsButtons(
  (object) => object.address.objectKey.startsWith('Tiles / '),
  ({object}) => [
    {
      label: 'Swap colours',
      after: object.props.ink,
      onClick: () => {
        const {ground, ink} = object.value
        studio.transaction(({set}) => {
          set(object.props.ground, ink)
          set(object.props.ink, ground)
        })
      },
    },
    {
      label: 'Quarter turn',
      after: object.props.turn,
      onClick: () =>
        studio.transaction(({set}) =>
          set(object.props.turn, (object.value.turn + 90) % 360),
        ),
    },
    {
      label: object.value.scale < 1 ? 'Grow' : 'Shrink',
      svgSource: resizeIcon,
      onClick: () => resizeTile(object, object.value.scale < 1 ? 1 : 0.5),
    },
    {
      label: 'Reset tile',
      title: 'Back to the default values',
      onClick: () => studio.transaction(({unset}) => unset(object.props)),
    },
  ],
)
studio.addDetailsButtons(sheet, [
  {label: 'Shuffle', svgSource: shuffleIcon, onClick: shuffle},
])

/** The button stays disabled until this resolves. */
async function resizeTile(object: Tile['object'], to: number) {
  const from = object.value.scale
  const duration = prefersReducedMotion ? 0 : 500
  const start = performance.now()
  const scrub = studio.scrub()
  for (let t = 0; t < 1;) {
    const now = await new Promise(requestAnimationFrame)
    t = duration ? Math.min(1, Math.max(0, now - start) / duration) : 1
    const eased = 1 - (1 - t) ** 3
    scrub.capture(({set}) =>
      set(object.props.scale, from + (to - from) * eased),
    )
  }
  scrub.commit()
}

let folderCollapsed = false
const calls: Array<[what: string, code: string, run: () => void]> = [
  ['Shuffle in one undo step', 'studio.transaction()', shuffle],
  [
    'Select a random tile',
    'studio.setSelection()',
    () => studio.setSelection([pick(tiles).object]),
  ],
  [
    'Open both panes',
    'studio.panes.open()',
    () => {
      studio.panes.open('pattern-map')
      studio.panes.open('shuffler')
    },
  ],
  [
    'Fold the Tiles folder',
    'setOutlineNamespaceCollapsed()',
    () => {
      folderCollapsed = !folderCollapsed
      sheet.setOutlineNamespaceCollapsed('Tiles', folderCollapsed)
    },
  ],
  [
    'Say something',
    'notify.info()',
    () =>
      notify.info(
        `${tiles.length} tiles, ${shapeNames.length} shapes`,
        'An info notification.',
      ),
  ],
  [
    'Share good news',
    'notify.success()',
    () => notify.success('Pattern exported', 'A success notification.'),
  ],
  [
    'Raise a concern',
    'notify.warning()',
    () => notify.warning('Two reds are touching', 'A warning notification.'),
  ],
  [
    'Report a failure',
    'notify.error()',
    () => notify.error('The printer is out of ink', 'An error notification.'),
  ],
]

const strip = document.createElement('div')
strip.className = 'calls'
shell.stage.appendChild(strip)
for (const [what, code, run] of calls) {
  const button = document.createElement('button')
  button.className = 'call pg-focus'
  button.innerHTML = `<span>${what}</span><code>${code}</code>`
  button.addEventListener('click', run)
  strip.appendChild(button)
}

void addPlayback(shell, sheet, {loop: true, still: 0})
