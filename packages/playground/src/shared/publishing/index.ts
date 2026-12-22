import {getProject, types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {dragToMove} from '../../kit/dragProp'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
  typeCss,
} from '../../kit/props'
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

const fade = {opacity: num(1, 0, 1), blur: num(0, 0, 40)}

/** Wraps the three pieces every object on the cover shares. */
const type = (weight: number, leading: number, tracking = 0) => {
  const {text, color, size, x, y, opacity, rotate, blur, ...rest} = textProps({
    text: '',
    color: '',
    weight,
    leading,
    tracking,
  })
  return rest
}

/** A prop object whose changes also refresh the JSON on the right. */
function part<T extends Record<string, any>>(
  name: string,
  props: T,
  apply: (values: any) => void,
) {
  const object = sheet.object(name, props)
  object.onValuesChange((v) => {
    apply(v)
    clearTimeout(timer)
    timer = window.setTimeout(readFile, 200)
  })
  return object
}
/** A piece of type on the cover, set the same way everywhere. */
function addText(
  name: string,
  selector: string,
  design: Parameters<typeof textProps>[0],
) {
  const element = $(selector)
  part(name, textProps(design), (v) => applyText(element, v, {unit: 'px'}))
}
const px = (n: number) => `${n}px`
const ink = '#fff6ea'

const magazine = sheet.object('Magazine', {
  turn: types.number(0, {range: [-90, 90], nudgeMultiplier: 0.5}),
  tilt: types.number(0, {range: [-90, 90], nudgeMultiplier: 0.5}),
  size: types.number(1, {range: [0.5, 1.5], nudgeMultiplier: 0.01}),
  roll: num(0, -180, 180),
  x: num(0, -700, 700),
  y: num(0, -500, 500),
  width: num(700, 300, 1000),
  height: num(980, 400, 1300),
  perspective: num(2800, 400, 8000),
})
magazine.onValuesChange((v) => {
  const element = $('.magazine')
  element.style.transform = `scale(${v.size}) rotateX(${v.tilt}deg) rotateY(${v.turn}deg)`
  element.style.rotate = v.roll ? `${v.roll}deg` : ''
  element.style.translate = v.x || v.y ? `${v.x}px ${v.y}px` : ''
  setVars(element, {'--mag-w': px(v.width), '--mag-h': px(v.height)})
  frame.style.setProperty('--perspective', px(v.perspective))
})

part(
  'Magazine / Cover',
  {
    top: colour('#ff3a66'),
    middle: colour('#ff5350'),
    bottom: colour('#ff7220'),
    angle: num(180, 0, 360, 'gradient angle °'),
    pool: colour('#5a0e00', 0.62, 'orb shadow'),
    cornerLeft: num(2, 0, 120),
    cornerRight: num(5, 0, 120),
    gloss: num(1, 0, 1),
  },
  (v) => {
    setVars($('.magazine'), {
      '--radius': `${v.cornerLeft}px ${v.cornerRight}px ${v.cornerRight}px ${v.cornerLeft}px`,
    })
    setVars($('.cover'), {
      '--top': v.top,
      '--middle': v.middle,
      '--bottom': v.bottom,
      '--angle': `${v.angle}deg`,
      '--pool': v.pool,
      '--gloss': v.gloss,
    })
  },
)
part(
  'Magazine / Pages',
  {
    color: colour('#f1ede4'),
    right: num(9, 0, 60, 'thickness'),
    bottom: num(8, 0, 60, 'drop'),
    shadow: num(1, 0, 2),
  },
  (v) =>
    setVars($('.magazine'), {
      '--pages': v.color,
      '--pages-right': px(v.right),
      '--pages-bottom': px(v.bottom),
      '--page-shadow': v.shadow,
    }),
)

/** Shared by the items: it is the one place that sets a type and its place. */
const faded = (element: HTMLElement, v: any) => {
  element.style.setProperty('--fade', String(v.opacity))
  element.style.filter = v.blur ? `blur(${v.blur}px)` : ''
}

addItem(
  sheet.object('Masthead', {
    ...at(-8, 74),
    size: types.number(400, {range: [100, 600], nudgeMultiplier: 1}),
    colour: types.rgba({r: 1, g: 0.965, b: 0.918, a: 1}),
    reveal,
    line1: types.string('OFF'),
    line2: types.string('GRID'),
    line2Size: num(0.795, 0.2, 1.5, 'second line size ×'),
    lineGap: num(0.56, -0.5, 2),
    ...type(800, 0.76, -0.075),
    ...fade,
  }),
  '.masthead',
  (element, v) => {
    element.style.setProperty('--size', String(v.size))
    element.style.setProperty('--color', v.colour.toString())
    element.style.setProperty('--line2', `${v.line2Size}em`)
    element.style.setProperty('--line-gap', `${v.lineGap}em`)
    Object.assign(element.style, typeCss(v))
    const [first, second] = Array.from(element.querySelectorAll('i'))
    if (first.textContent !== v.line1) first.textContent = v.line1
    if (second.textContent !== v.line2) second.textContent = v.line2
    faded(element, v)
  },
)

const shapes = {
  circle: {radius: '50%', clip: 'none'},
  squircle: {radius: '28%', clip: 'none'},
  square: {radius: '0', clip: 'none'},
  arch: {radius: '50% 50% 0 0', clip: 'none'},
  diamond: {radius: '0', clip: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)'},
  hexagon: {
    radius: '0',
    clip: 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%)',
  },
}
const shapeProp = (value: keyof typeof shapes) =>
  types.stringLiteral(value, {
    circle: 'Circle',
    squircle: 'Squircle',
    square: 'Square',
    arch: 'Arch',
    diamond: 'Diamond',
    hexagon: 'Hexagon',
  })
addItem(
  sheet.object('Orb', {
    ...at(350, 490),
    size: types.number(1, {range: [0, 2], nudgeMultiplier: 0.01}),
    reveal,
    width: num(487, 60, 1000),
    height: num(487, 60, 1000),
    shape: shapeProp('circle'),
    zoom: num(144.6, 50, 400, 'artwork zoom %'),
    panX: num(50, -100, 200, 'artwork x %'),
    panY: num(42.9, -100, 200, 'artwork y %'),
    hue: num(0, -180, 180, 'hue shift'),
    saturation: num(1, 0, 3),
    brightness: num(1, 0, 2),
    contrast: num(1, 0, 3),
    wash: colour('#ffd400', 1, 'wash colour'),
    washTo: colour('#ff2a6d', 1, 'wash to'),
    washAmount: num(0, 0, 1),
    washAngle: num(160, 0, 360),
    glow: colour('#ffffff', 0, 'glow colour'),
    glowBlur: num(0, 0, 300),
    glowSpread: num(0, 0, 120),
    rings: num(0, 0, 12, 'ring count'),
    ringGap: num(14, 0, 80),
    ringWidth: num(3, 0, 40),
    ringColor: colour('#fff6ea', 0.5),
    ringFade: num(0.12, 0, 1, 'fade per ring'),
    ...fade,
  }),
  '.orb',
  (element, v) => {
    element.style.scale = String(v.size * v.reveal)
    const art = element.querySelector<HTMLElement>('.art')!
    const shape = shapes[v.shape as keyof typeof shapes]
    const wash = v.washAmount > 0
    const filter = [
      v.hue && `hue-rotate(${v.hue}deg)`,
      v.saturation !== 1 && `saturate(${v.saturation})`,
      v.brightness !== 1 && `brightness(${v.brightness})`,
      v.contrast !== 1 && `contrast(${v.contrast})`,
    ]
      .filter(Boolean)
      .join(' ')
    art.style.filter = filter
    setVars(element, {
      '--w': px(v.width),
      '--h': px(v.height),
      '--shape': shape.radius,
      '--clip': shape.clip,
      '--zoom': `${v.zoom}%`,
      '--pan-x': `${v.panX}%`,
      '--pan-y': `${v.panY}%`,
      '--wash': wash
        ? `linear-gradient(${v.washAngle}deg, color-mix(in srgb, ${v.wash} ${
            v.washAmount * 100
          }%, transparent), color-mix(in srgb, ${v.washTo} ${
            v.washAmount * 100
          }%, transparent))`
        : 'none',
      '--glow': v.glow,
      '--glow-blur': px(v.glowBlur),
      '--glow-spread': px(v.glowSpread),
    })
    // Each ring is a thin band a little further out than the last.
    const count = Math.round(v.rings)
    const first = Math.max(v.width, v.height) / 2
    const reach = count * (v.ringGap + v.ringWidth)
    const rings = element.querySelector<HTMLElement>('.rings')!
    const stops = Array.from({length: count}, (_, i) => {
      const from = first + (i + 1) * v.ringGap + i * v.ringWidth
      const colour = `rgba(${Math.round(v.ringColor.r * 255)}, ${Math.round(
        v.ringColor.g * 255,
      )}, ${Math.round(v.ringColor.b * 255)}, ${
        v.ringColor.a * Math.max(0, 1 - i * v.ringFade)
      })`
      return `transparent ${from}px, ${colour} ${from}px, ${colour} ${
        from + v.ringWidth
      }px, transparent ${from + v.ringWidth}px`
    })
    const size = (first + reach) * 2
    setVars(rings, {
      '--rings': count
        ? `radial-gradient(circle, ${stops.join(', ')})`
        : 'none',
      '--rings-size': px(size),
    })
    faded(element, v)
  },
)

addItem(
  sheet.object('Lead story', {
    ...at(36, 830),
    reveal,
    width: num(440, 120, 900),
    scale: num(1, 0.3, 3),
    ...fade,
  }),
  '.lead',
  (element, v) => {
    element.style.setProperty('--width', px(v.width))
    element.style.scale = v.scale === 1 ? '' : String(v.scale)
    faded(element, v)
  },
)
addText('Lead story / Headline', '.lead b', {
  text: 'The quiet internet',
  color: ink,
  weight: 700,
  tracking: -0.05,
  leading: 0.95,
})
addText('Lead story / Deck', '.lead span', {
  text: 'Eleven people who host their own corner of the web, and what broke first.',
  color: ink,
  weight: 500,
  tracking: -0.01,
  leading: 1.25,
})

addItem(
  sheet.object('Stories', {
    ...at(32, 26),
    reveal,
    columns: num(3, 1, 3),
    gap: num(20, 0, 120),
    width: num(636, 120, 1000),
    rule: num(2, 0, 12, 'rule thickness'),
    ruleColor: colour('#fff6ea', 0, 'rule colour (alpha 0 = text)'),
    padding: num(8, 0, 60, 'space under rule'),
    scale: num(1, 0.3, 3),
    ...fade,
  }),
  '.list',
  (element, v) => {
    setVars(element, {
      '--columns': Math.round(v.columns),
      '--gap': px(v.gap),
      '--width': px(v.width),
      '--rule': px(v.rule),
      '--pad': px(v.padding),
    })
    if (v.ruleColor.a > 0)
      element.style.setProperty('--rule-color', v.ruleColor.toString())
    else element.style.removeProperty('--rule-color')
    element.style.scale = v.scale === 1 ? '' : String(v.scale)
    faded(element, v)
  },
)
for (const [i, text] of [
  'Solar in the rain',
  'A radio for one valley',
  'How to lose a signal',
].entries()) {
  addText(`Stories / Story ${i + 1}`, `.list span:nth-child(${i + 1})`, {
    text,
    color: ink,
    weight: 600,
    tracking: -0.015,
    leading: 1.15,
  })
}

addItem(
  sheet.object('Barcode', {
    ...at(490, 846),
    reveal,
    width: num(168, 60, 500),
    barHeight: num(62, 10, 200),
    paper: colour('#ffffff'),
    ink: colour('#0c0a0a', 1, 'bar colour'),
    scale: num(1, 0.3, 3),
    ...fade,
  }),
  '.barcode',
  (element, v) => {
    setVars(element, {
      '--width': px(v.width),
      '--bars': px(v.barHeight),
      '--stock': v.paper,
      '--ink': v.ink,
    })
    element.style.scale = v.scale === 1 ? '' : String(v.scale)
    faded(element, v)
  },
)
addText('Barcode / Issue', '.issue', {
  text: '09',
  color: '#0c0a0a',
  weight: 800,
  tracking: -0.04,
  leading: 1,
})
addText('Barcode / Date', '.date', {
  text: 'Winter 2026',
  color: '#0c0a0a',
  weight: 500,
  leading: 1,
})
addText('Barcode / Price', '.price', {
  text: '€18',
  color: '#0c0a0a',
  weight: 500,
  leading: 1,
})

addItem(
  sheet.object('Sticker', {
    ...at(566, 640),
    size: types.number(190, {range: [80, 400], nudgeMultiplier: 1}),
    text: types.string('Free map inside'),
    colour: types.rgba({r: 0.863, g: 1, b: 0.27, a: 1}),
    reveal,
    shape: shapeProp('circle'),
    shine: num(0.55, 0, 1),
    shadow: num(1, 0, 3),
    ring: num(1, 0, 20, 'ring thickness'),
    ringColor: colour('#ffffff', 0.35),
    ...fade,
  }),
  '.sticker',
  (element, v) => {
    const shape = shapes[v.shape as keyof typeof shapes]
    setVars(element, {
      '--size': v.size,
      '--color': v.colour,
      '--shape': shape.radius,
      '--clip': shape.clip,
      '--shine': v.shine,
      '--shadow': v.shadow,
      '--ring': px(v.ring),
      '--ring-color': v.ringColor,
    })
    // It lands from above the page.
    element.style.scale = String(3 - 2 * v.reveal)
    element.style.opacity = String(Math.min(v.reveal * 2.5, 1) * v.opacity)
    element.style.filter = v.blur ? `blur(${v.blur}px)` : ''
    element.querySelector('b')!.textContent = v.text
  },
)
// The headline words come from `Sticker`'s own `text`, so this only sets type.
const {text: _, ...stickerType} = textProps({
  text: '',
  color: '#11140a',
  weight: 800,
  tracking: -0.055,
  leading: 0.88,
})
part('Sticker / Headline', stickerType, (v) =>
  applyText(
    $('.sticker b'),
    {...v, text: $('.sticker b').textContent ?? ''},
    {unit: 'px'},
  ),
)
addText('Sticker / Caption', '.sticker span', {
  text: '72 springs,\nno names',
  color: '#11140a',
  weight: 600,
  tracking: -0.01,
  leading: 1.15,
})

part(
  'Page / Background',
  {
    background: colour('#1a2cd8'),
    glow: colour('#4a62ff'),
    glowX: num(34, 0, 100),
    glowY: num(26, 0, 100),
  },
  (v) =>
    setVars(shell.root, {
      '--page-bg': v.background,
      '--page-glow': v.glow,
      '--page-glow-x': `${v.glowX}%`,
      '--page-glow-y': `${v.glowY}%`,
    }),
)
part(
  'Page / Editor',
  {
    panel: colour('#0d0e14'),
    tabInk: colour('#f2f3f8', 1, 'tab and heading colour'),
    muted: colour('#7f8396', 1, 'header and footer colour'),
    keys: colour('#9fb2ff'),
    numbers: colour('#ffb27a'),
    strings: colour('#8fe3b0'),
    punctuation: colour('#6b6f82'),
    accent: colour('#dcff45', 1, 'highlight colour'),
    radius: num(14, 0, 60),
    codeSize: num(1, 0.5, 1.6, 'code size ×'),
  },
  (v) =>
    setVars($('.editor'), {
      '--panel': v.panel,
      '--tab-ink': v.tabInk,
      '--muted': v.muted,
      '--keys': v.keys,
      '--numbers': v.numbers,
      '--strings': v.strings,
      '--punct': v.punctuation,
      '--accent': v.accent,
      '--radius': px(v.radius),
      '--code-size': v.codeSize,
    }),
)
addGrade(shell, sheet)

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
