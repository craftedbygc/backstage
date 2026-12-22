import {getProject, types} from '@unseenco/backstage'
import type {
  ISheetObject,
  UnknownShorthandCompoundProps,
} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyPlace,
  applyText,
  colour,
  num,
  placeProps,
  setVars,
  textProps,
} from '../../kit/props'
import {CORES, css, dieCells, FRAME, page, PORTRAIT} from './scene'
import type {Floorplan} from './scene'
import state from './state.json'

/**
 * The specs section of a product page, with no canvas: every tile is an object
 * whose props become CSS variables, so numbers, bars and rings all run off one
 * timeline.
 *
 * Each tile carries the same groups (`number`, `label`, `caption`, `surface`,
 * its place) plus the props of its own artwork, so a person or an AI agent can
 * restyle one tile without learning the others.
 */
studio.initialize(demoStudio('Feature grid', httpVersionsProvider))

const project = getProject('Feature grid', {state})
const sheet = project.sheet('Specs')

const shell = mountDemoShell({
  studio,
  title: 'Feature grid',
  description:
    'Click a tile and change its <strong>value</strong>, or drag its bar in the sequencer to make it arrive sooner.',
  css,
  breakout: 0,
})
const frame = shell.addFrame(FRAME.width, FRAME.height, {portrait: PORTRAIT})
frame.element.innerHTML = page

const amount = (value: number) => num(value, 0, 1)
const ice = types.rgba({r: 0.18, g: 0.58, b: 1, a: 1})
const count = (value: number, min: number, max: number) =>
  types.number(value, {range: [min, max], nudgeMultiplier: 1})
const px = (value: number, min: number, max: number, label?: string) =>
  num(value, min, max, label)

type TextValues = Parameters<typeof applyText>[1]
type TextStyle = Pick<
  TextValues,
  'font' | 'size' | 'weight' | 'tracking' | 'leading'
>

/** The type settings of `textProps`, without the words and the place. */
const typeStyle = (design: {
  weight: number
  tracking: number
  leading: number
}) => {
  const {font, size, weight, tracking, leading} = textProps({
    text: '',
    color: '#000000',
    ...design,
  })
  return {font, size, weight, tracking, leading}
}

const typeset = (
  element: HTMLElement,
  text: string,
  style: TextStyle,
  color: {toString(): string},
) =>
  applyText(element, {
    ...style,
    text,
    color,
    caps: false,
    x: 0,
    y: 0,
    rotate: 0,
    opacity: 1,
    blur: 0,
  })

const tilePlace = () => {
  const {x, y, scale, rotate} = placeProps()
  return {x, y, scale, rotate}
}

/** A flat colour, or a gradient from it towards a second colour. */
const surfaceProps = (color: string) => ({
  color: colour(color),
  gradient: amount(0),
  color2: colour('#c7d2fe', 1, 'gradient to'),
  angle: num(135, -180, 360, 'gradient angle °'),
})
type SurfaceValues = {
  color: {toString(): string}
  color2: {toString(): string}
  angle: number
  gradient: number
}
const surface = (s: SurfaceValues) =>
  s.gradient > 0
    ? `linear-gradient(${s.angle}deg, ${s.color}, color-mix(in oklab, ${
        s.color
      }, ${s.color2} ${+(s.gradient * 100).toFixed(1)}%))`
    : String(s.color)

const query = <T extends HTMLElement>(root: ParentNode, selector: string) =>
  root.querySelector<T>(selector)!

const tileProps = (design: {
  value: number
  max: number
  text: string
  label: string
  leading: number
}) => ({
  in: amount(1),
  value: types.number(design.value, {range: [0, design.max]}),
  text: types.string(design.text),
  accent: ice,
  ink: colour('#101114'),
  number: types.compound(typeStyle({weight: 600, tracking: -0.065, ...design})),
  label: types.compound({
    text: types.string(design.label),
    size: num(1, 0.2, 4, 'size ×'),
    weight: types.number(500, {range: [100, 900]}),
  }),
  caption: types.compound({
    size: num(1, 0.2, 4, 'size ×'),
    weight: types.number(500, {range: [100, 900]}),
    color: colour('#6d6f78'),
  }),
  surface: types.compound(surfaceProps('#ffffff')),
  radius: px(28, 0, 200),
  padding: num(1, 0, 3, 'padding ×'),
  ...tilePlace(),
})
type TileValues = ISheetObject<ReturnType<typeof tileProps>>['value']

function addTile<E extends UnknownShorthandCompoundProps>(
  name: string,
  design: Parameters<typeof tileProps>[0] & {decimals?: number},
  extra: E,
  apply: (
    tile: HTMLElement,
    v: ISheetObject<ReturnType<typeof tileProps> & E>['value'],
  ) => void,
) {
  const tile = query(frame.element, `[data-tile='${name}']`)
  const object = sheet.object(`Tiles / ${name}`, {
    ...tileProps(design),
    ...extra,
  })
  const [number, unit, caption] = [
    query(tile, 'b'),
    query(tile, '.unit'),
    query(tile, 'small'),
  ]
  object.onValuesChange((v) => {
    const common: TileValues = v
    setVars(tile, {
      '--in': common.in,
      '--fill': (v as {fill?: number}).fill ?? 1,
      '--accent': common.accent,
      '--ink': common.ink,
      '--surface': surface(common.surface),
      '--radius': `${common.radius}px`,
      '--padding': common.padding,
    })
    typeset(
      number,
      common.value.toFixed(design.decimals ?? 0),
      common.number,
      common.ink,
    )
    typeset(
      unit,
      common.label.text,
      {font: 'sans', tracking: -0.04, leading: 1, ...common.label},
      common.ink,
    )
    typeset(
      caption,
      common.text,
      {font: 'sans', tracking: -0.01, leading: 19 / 14, ...common.caption},
      common.caption.color,
    )
    applyPlace(tile, {...common, opacity: 1, blur: 0}, {unit: 'px'})
    apply(tile, v)
  })
  tile.addEventListener('click', () => studio.setSelection([object]))
  return object
}

query(frame.element, '.lanes')
  .querySelectorAll<HTMLElement>('i')
  .forEach((lane, i) => lane.style.setProperty('--lane', `${i * -26}px`))

/** Keeps `parent` at `n` children made by `make`. */
const keepCount = (parent: HTMLElement, n: number, make: () => HTMLElement) => {
  while (parent.children.length > n) parent.lastElementChild!.remove()
  while (parent.children.length < n) parent.appendChild(make())
}
const cell = () => document.createElement('i')

addTile(
  'Cores',
  {
    value: 24,
    max: 64,
    text: 'Sixteen for speed, eight for idling.',
    label: 'cores',
    leading: 1,
  },
  {
    cells: types.compound({
      count: count(CORES, 1, 64),
      columns: count(6, 1, 16),
      size: px(15, 4, 48),
      gap: px(5, 0, 24),
      radius: px(4, 0, 24),
      off: colour('#e6e7ec'),
    }),
  },
  (tile, {value, cells}) => {
    const grid = query(tile, '.cores')
    keepCount(grid, cells.count, cell)
    setVars(grid, {
      '--columns': cells.columns,
      '--cell': `${cells.size}px`,
      '--cell-gap': `${cells.gap}px`,
      '--cell-radius': `${cells.radius}px`,
      '--off': cells.off,
    })
    grid.querySelectorAll('i').forEach((core, i) => {
      core.toggleAttribute('data-on', i < Math.round(value))
    })
  },
)

addTile(
  'Speed',
  {
    value: 3.1,
    max: 10,
    decimals: 1,
    text: 'Exporting an hour of 8K film.',
    label: '× faster',
    leading: 0.86,
  },
  {
    fill: amount(1),
    race: types.compound({
      leader: types.string('G2'),
      rival: types.string('G1'),
      barHeight: px(40, 6, 90),
      radius: px(12, 0, 45),
      track: colour('#f0f0f4'),
      rivalColor: colour('#b9bbc5'),
    }),
  },
  (tile, {value, race}) => {
    query(tile, '.lead').textContent = race.leader
    query(tile, '.rival').textContent = race.rival
    setVars(tile, {
      '--times': Math.max(value, 1),
      '--bar-height': `${race.barHeight}px`,
      '--bar-radius': `${race.radius}px`,
      '--track': race.track,
      '--rival': race.rivalColor,
    })
  },
)

addTile(
  'Battery',
  {
    value: 31,
    max: 60,
    text: 'Of video, on one charge.',
    label: 'hours',
    leading: 0.8,
  },
  {
    fill: amount(0.86),
    ring: types.compound({
      size: px(262, 80, 420),
      hole: num(85, 0, 97, 'hole %'),
      start: num(0, -180, 180, 'start °'),
      track: colour('#ececf1'),
    }),
  },
  (tile, {ring}) =>
    setVars(tile, {
      '--ring': `${ring.size}px`,
      '--hole': ring.hole,
      '--start': ring.start,
      '--track': ring.track,
    }),
)

addTile(
  'Bandwidth',
  {
    value: 546,
    max: 999,
    text: 'Unified memory, up to 128 GB.',
    label: 'GB/s',
    leading: 1,
  },
  {
    fill: amount(0.8),
    lanes: types.compound({
      count: count(4, 1, 16),
      gap: px(8, 0, 30),
      width: px(150, 40, 420),
      height: px(9, 2, 36),
      stagger: px(26, -80, 80),
      track: colour('#ececf1'),
    }),
  },
  (tile, {lanes}) => {
    const group = query(tile, '.lanes')
    keepCount(group, lanes.count, cell)
    setVars(tile, {
      '--lane-gap': `${lanes.gap}px`,
      '--lanes-width': `${lanes.width}px`,
      '--lane-height': `${lanes.height}px`,
      '--track': lanes.track,
    })
    group.querySelectorAll<HTMLElement>('i').forEach((lane, i) => {
      lane.style.setProperty('--lane', `${i * -lanes.stagger}px`)
    })
  },
)

addTile(
  'Noise',
  {
    value: 0,
    max: 40,
    text: 'There is no fan to hear.',
    label: 'dB',
    leading: 1,
  },
  {
    fill: amount(1),
    wave: types.compound({
      width: px(160, 40, 420),
      height: px(60, 10, 200),
      stroke: px(3, 1, 14),
      ripple: px(0, 0, 30),
    }),
  },
  (tile, {value, fill, wave}) => {
    // The fan noise of the old chip, dying away.
    const points = Array.from({length: 101}, (_, i) => {
      const fade = Math.sin((i / 100) * Math.PI)
      const noise =
        Math.sin(i * 0.9 + fill * 30) * Math.sin(i * 0.23 + fill * 9)
      const ripple = Math.sin(i * 0.37 + fill * 30) * wave.ripple
      return `${i * 3},${(30 + (noise * value * 0.7 + ripple) * fade).toFixed(
        1,
      )}`
    })
    query(tile, 'path').setAttribute('d', `M${points.join('L')}`)
    setVars(tile, {
      '--wave-width': `${wave.width}px`,
      '--wave-height': `${wave.height}px`,
      '--stroke': wave.stroke,
    })
  },
)

// The chip is the picture of the page: a tile, a package, the name on it.
const chip = sheet.object('Chip', {
  in: amount(1),
  text: types.string('Glacier G2. Our fastest chip runs coolest.'),
  power: amount(1),
  glow: types.rgba({r: 0.16, g: 0.6, b: 1, a: 1}),
  sweep: types.number(130, {range: [0, 360]}),
  tilt: types.number(0, {range: [-90, 90]}),
  turn: types.number(0, {range: [-90, 90]}),
  base: colour('#08090c'),
  halo: types.compound({
    amount: amount(0.46),
    size: num(72, 10, 200, 'size %'),
    x: num(50, 0, 100, 'x %'),
    y: num(44, 0, 100, 'y %'),
  }),
  caption: types.compound({
    size: num(1, 0.2, 4, 'size ×'),
    weight: types.number(500, {range: [100, 900]}),
    color: colour('#ffffff', 0.66),
  }),
  radius: px(28, 0, 200),
  padding: num(1, 0, 3, 'padding ×'),
  ...tilePlace(),
})
const chipTile = query(frame.element, '.chip')
chip.onValuesChange((v) => {
  setVars(chipTile, {
    '--in': v.in,
    '--power': v.power,
    '--glow': v.glow,
    '--sweep': v.sweep,
    '--tilt': v.tilt,
    '--turn': v.turn,
    '--base': v.base,
    '--halo': +(v.halo.amount * 100).toFixed(2),
    '--halo-size': `${v.halo.size}%`,
    '--halo-x': `${v.halo.x}%`,
    '--halo-y': `${v.halo.y}%`,
    '--radius': `${v.radius}px`,
    '--padding': v.padding,
  })
  typeset(
    query(chipTile, 'small'),
    v.text,
    {font: 'sans', tracking: -0.01, leading: 19 / 14, ...v.caption},
    v.caption.color,
  )
  applyPlace(chipTile, {...v, opacity: 1, blur: 0}, {unit: 'px'})
})
chipTile.addEventListener('click', () => studio.setSelection([chip]))

// One line, so no leading or caps.
const {
  leading: _l,
  caps: _c,
  ...nameStyle
} = textProps({
  text: 'G2',
  color: '#ffffff',
  weight: 600,
  tracking: -0.07,
  leading: 1,
})
const name = sheet.object('Chip / Name', {...nameStyle, shadow: num(1, 0, 3)})
name.onValuesChange((v) => {
  const element = query(chipTile, 'strong')
  applyText(element, {...v, leading: 1, caps: false}, {unit: 'px'})
  element.style.setProperty('--text-shadow', String(v.shadow))
})

const pinsFor = (side: string) => {
  const row = document.createElement('div')
  row.className = side
  return row
}
const pins = query(chipTile, '.pins')
const sides = ['top', 'bottom', 'left', 'right'].map(pinsFor)
pins.append(...sides)

const pack = sheet.object('Chip / Package', {
  size: num(1, 0.3, 1.5, 'size ×'),
  offsetY: px(0, -120, 120, 'offset y'),
  radius: px(30, 0, 134),
  inset: px(15, 0, 60),
  bodyAngle: num(145, -180, 360, 'body angle °'),
  body: types.compound({
    from: colour('#34373f'),
    middle: colour('#0d0e12'),
    to: colour('#22252b'),
  }),
  die: types.compound({
    color: colour('#050608'),
    radius: px(17, 0, 100),
    gap: px(3, 0, 16),
    blockRadius: px(4, 0, 40),
    floorplan: types.stringLiteral('cores', {
      cores: 'Cores',
      quad: 'Quad',
      mosaic: 'Mosaic',
      fine: 'Fine',
    }),
    circuit: num(1, 0, 2, 'circuit lines'),
    pitchX: px(5, 2, 30),
    pitchY: px(7, 2, 30),
  }),
  silicon: types.compound({
    dark: colour('#0d1a2b'),
    bright: colour('#eafaff'),
    deep: colour('#17406b'),
    edge: colour('#0c1524'),
  }),
  glowSize: num(1, 0, 3, 'glow size ×'),
  shadow: num(1, 0, 1.4),
  sheen: num(1, 0, 2.9),
  pins: types.compound({
    count: types.number(0, {
      range: [0, 24],
      nudgeMultiplier: 1,
      label: 'per side, 0 = off',
    }),
    length: px(10, 2, 40),
    width: px(4, 1, 16),
    color: colour('#c9a24a'),
  }),
})
const die = query(chipTile, '.die')
let floorplan: Floorplan = 'cores'
pack.onValuesChange((v) => {
  setVars(chipTile, {
    '--chip-size': v.size,
    '--package-y': `${v.offsetY}px`,
    '--package-radius': `${v.radius}px`,
    '--inset': `${v.inset}px`,
    '--body-angle': `${v.bodyAngle}deg`,
    '--body-a': v.body.from,
    '--body-b': v.body.middle,
    '--body-c': v.body.to,
    '--die': v.die.color,
    '--die-radius': `${v.die.radius}px`,
    '--die-gap': `${v.die.gap}px`,
    '--block-radius': `${v.die.blockRadius}px`,
    '--circuit': v.die.circuit,
    '--pitch-x': `${v.die.pitchX}px`,
    '--pitch-y': `${v.die.pitchY}px`,
    '--si-dark': v.silicon.dark,
    '--si-bright': v.silicon.bright,
    '--si-deep': v.silicon.deep,
    '--si-edge': v.silicon.edge,
    '--glow-size': v.glowSize,
    '--drop': v.shadow,
    '--sheen': v.sheen,
    '--pin': v.pins.color,
    '--pin-length': `${v.pins.length}px`,
    '--pin-width': `${v.pins.width}px`,
  })
  if (v.die.floorplan !== floorplan) {
    floorplan = v.die.floorplan
    die.innerHTML = dieCells(floorplan)
  }
  const pinCount = Math.round(v.pins.count)
  for (const side of sides) keepCount(side, pinCount, cell)
})

// The grid itself: how the tiles sit, and the page behind them.
const layout = sheet.object('Grid / Layout', {
  gap: px(14, 0, 60),
  paddingX: px(16, 0, 160),
  paddingY: px(12, 0, 160),
  corners: num(1, 0, 3, 'corners ×'),
  mirror: types.boolean(false),
  columns: types.compound({
    left: num(1, 0.2, 4, 'left, landscape'),
    middle: num(1.12, 0.2, 4, 'middle, landscape'),
    right: num(1, 0.2, 4, 'right, landscape'),
  }),
  rows: types.compound({
    top: num(1, 0.2, 4, 'top, landscape'),
    middle: num(1, 0.2, 4, 'middle, landscape'),
    bottom: num(1, 0.2, 4, 'bottom, landscape'),
  }),
})
layout.onValuesChange((v) => {
  const {columns: c, rows: r} = v
  setVars(frame.element, {
    '--gap': `${v.gap}px`,
    '--pad-x': `${v.paddingX}px`,
    '--pad-y': `${v.paddingY}px`,
    '--corners': v.corners,
    '--cols': `${c.left}fr ${c.middle}fr ${c.right}fr`,
    '--rows': `${r.top}fr ${r.middle}fr ${r.bottom}fr`,
  })
  frame.element.style.direction = v.mirror ? 'rtl' : ''
})

const patterns = {
  none: () => '',
  dots: (c: string, s: number) =>
    `radial-gradient(circle, ${c} 1.3px, transparent 1.6px) 0 0 / ${s}px ${s}px`,
  grid: (c: string, s: number) =>
    `linear-gradient(${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px`,
  lines: (c: string, s: number) =>
    `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${s}px)`,
}
const background = sheet.object('Page / Background', {
  top: colour('#ececf0'),
  bottom: colour('#ececf0'),
  angle: num(180, -180, 360, 'angle °'),
  spot: types.compound({
    amount: amount(0),
    color: colour('#ffffff'),
    x: num(50, 0, 100, 'x %'),
    y: num(30, 0, 100, 'y %'),
    size: num(60, 5, 150, 'size %'),
  }),
  pattern: types.compound({
    kind: types.stringLiteral('none', {
      none: 'None',
      dots: 'Dots',
      grid: 'Grid',
      lines: 'Lines',
    }),
    color: colour('#101114', 0.14),
    size: px(24, 6, 120),
  }),
})
background.onValuesChange((v) => {
  const {spot, pattern} = v
  const layers = [
    patterns[pattern.kind](String(pattern.color), pattern.size),
    spot.amount > 0 &&
      `radial-gradient(circle at ${spot.x}% ${spot.y}%, color-mix(in oklab, ${
        spot.color
      } ${+(spot.amount * 100).toFixed(1)}%, transparent), transparent ${
        spot.size
      }%)`,
    `linear-gradient(${v.angle}deg, ${v.top}, ${v.bottom})`,
  ]
  shell.root.style.background = layers.filter(Boolean).join(', ')
})

addGrade(shell, sheet)

void addPlayback(shell, sheet, {still: 7})
