import type {ISheet} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {DemoShell} from '../../kit/demoShell'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {records} from './records'

/**
 * Props for a record. They live on the instanced sheet, so changing one
 * changes all eight. The words come from `records.ts`; these only style them.
 */

const px = (n: number) => `${n}px`
const triplet = (c: {r: number; g: number; b: number}) =>
  [c.r, c.g, c.b].map((n) => Math.round(n * 255)).join(' ')

const patterns = {
  none: 'None',
  stripes: 'Stripes',
  dots: 'Dots',
  grid: 'Grid',
  checks: 'Checks',
  rays: 'Rays',
}
const patternImage = (kind: keyof typeof patterns, ink: string, s: number) => {
  switch (kind) {
    case 'stripes':
      return `repeating-linear-gradient(135deg, ${ink} 0 ${
        s / 4
      }px, transparent ${s / 4}px ${s / 2}px)`
    case 'dots':
      return `radial-gradient(circle, ${ink} ${s * 0.18}px, transparent ${
        s * 0.2
      }px) 0 0 / ${s}px ${s}px`
    case 'grid':
      return `linear-gradient(${ink} 0 ${s / 12}px, transparent ${
        s / 12
      }px) 0 0 / ${s}px ${s}px, linear-gradient(90deg, ${ink} 0 ${
        s / 12
      }px, transparent ${s / 12}px) 0 0 / ${s}px ${s}px`
    case 'checks':
      return `conic-gradient(${ink} 25%, transparent 0 50%, ${ink} 0 75%, transparent 0) 0 0 / ${s}px ${s}px`
    case 'rays':
      return `repeating-conic-gradient(from 0deg at 50% 100%, ${ink} 0 5deg, transparent 5deg 10deg)`
    default:
      return 'none'
  }
}

/** Existing props keep their CSS variable names; new ones are prefixed. */
const legacy = new Set(['lift', 'tilt', 'open', 'slide', 'spin', 'price'])

export function addRecordObjects(sheet: ISheet, element: HTMLElement) {
  const fine = {nudgeMultiplier: 0.01}
  const sleeve = sheet.object('Sleeve', {
    lift: types.number(0, {range: [-20, 40]}),
    tilt: types.number(0, {range: [-45, 45]}),
    open: types.number(0, {range: [-60, 60]}),
    size: num(184, 80, 230, 'size (px)'),
    radius: num(3, 0, 60),
    perspective: num(700, 150, 3000),
    shadow: num(1, 0, 3),
    shadowColor: colour('#462800'),
    rim: colour('#ffffff', 0.14, 'edge light'),
    sheen: num(1, 0, 1),
    tint: colour('#ff2a6d', 1, 'wash colour'),
    tintAmount: num(0, 0, 1, 'wash amount'),
    pattern: types.stringLiteral('none', patterns),
    patternInk: colour('#000000', 0.25),
    patternSize: num(28, 6, 120),
  })
  const disc = sheet.object('Disc', {
    slide: types.number(4, {range: [0, 200]}),
    spin: types.number(0, {range: [-720, 720]}),
    size: num(0.95, 0.3, 1.1, 'size ×'),
    vinylColor: colour('#1d1d20', 1, 'vinyl colour'),
    grooveColor: colour('#0a0a0b', 1, 'groove colour'),
    grooves: num(1, 0.4, 5, 'groove spacing ×'),
    shine: num(1, 0, 1),
    shadow: num(1, 0, 3),
    label: num(36, 10, 90, 'label size %'),
    hole: num(7, 0, 30, 'hole size %'),
    holeColor: colour('#ffc91f', 1, 'hole colour'),
    lines: num(1, 0, 1, 'label lines'),
    labelRing: colour('#000000', 0.7),
  })
  const text = sheet.object('Text', {
    price: types.number(0, {range: [0, 1], ...fine}),
  })
  const objects = [sleeve, disc, text]

  // Every prop is a CSS variable: its own name for the first six, and the
  // object's name in front of it for the rest.
  for (const object of objects) {
    const prefix = object.address.objectKey.toLowerCase()
    object.onValuesChange((values: {[prop: string]: unknown}) => {
      for (const [name, value] of Object.entries(values)) {
        const variable = legacy.has(name) ? name : `${prefix}-${name}`
        element.style.setProperty(`--${variable}`, String(value))
      }
    })
  }
  sleeve.onValuesChange((v) => {
    setVars(element, {
      '--sleeve-shadowColor': triplet(v.shadowColor),
      '--sleeve-pattern-image': patternImage(
        v.pattern,
        v.patternInk.toString(),
        v.patternSize,
      ),
    })
    // A wash of nothing costs nothing.
    if (v.tintAmount > 0)
      element.style.setProperty(
        '--sleeve-tint',
        `rgb(${triplet(v.tint)} / ${v.tintAmount})`,
      )
    else element.style.removeProperty('--sleeve-tint')
  })

  // The large type on the sleeves that have no picture.
  const type = element.querySelector<HTMLElement>('.type')
  const {text: _, ...typeBase} = textProps({
    text: '',
    color: '#000000',
    weight: 800,
    tracking: -0.08,
    leading: 0.76,
  })
  const typeObject = sheet.object('Sleeve / Type', {
    ...typeBase,
    font: types.stringLiteral('default', {
      default: 'Default',
      sans: 'Sans',
      serif: 'Serif',
      slab: 'Slab',
      mono: 'Mono',
      condensed: 'Condensed',
      rounded: 'Rounded',
      poster: 'Poster',
    }),
    color: colour('#000000', 0, 'ink (alpha 0 = each sleeve’s own)'),
  })
  typeObject.onValuesChange((v) => {
    if (!type) return
    const {color, font, ...rest} = v
    applyText(
      type,
      {
        ...rest,
        color: '',
        font: font === 'default' ? 'sans' : font,
        text: type.textContent ?? '',
      },
      {unit: 'px'},
    )
    if (font === 'default') type.style.fontFamily = ''
    if (color.a > 0) type.style.setProperty('--type-ink', color.toString())
    else type.style.removeProperty('--type-ink')
    type.style.color = ''
  })

  // The three lines under the sleeve. The price fades with its own prop, so
  // it only takes a type, not a place.
  const lines = [
    [
      'Title',
      'strong',
      {weight: 600, leading: 19 / 17, tracking: -0.3 / 17, color: '#14110a'},
    ],
    [
      'Artist',
      '.artist',
      {weight: 500, leading: 19 / 15, tracking: -0.02, color: '#14110a'},
    ],
    [
      'Price',
      '.price',
      {weight: 600, leading: 19 / 15, tracking: -0.02, color: '#14110a'},
    ],
  ] as const
  for (const [name, selector, design] of lines) {
    const target = element.querySelector<HTMLElement>(selector)!
    const {
      text: _t,
      x,
      y,
      rotate,
      opacity,
      blur,
      ...style
    } = textProps({text: '', ...design})
    const props =
      name === 'Price'
        ? style
        : name === 'Artist'
          ? {...style, x, y, rotate, blur, opacity: num(0.68, 0, 1)}
          : {...style, x, y, rotate, blur, opacity}
    const object = sheet.object(`Text / ${name}`, props)
    object.onValuesChange((v: any) => {
      applyText(
        target,
        {
          x: 0,
          y: 0,
          rotate: 0,
          blur: 0,
          opacity: 1,
          ...v,
          text: target.textContent ?? '',
        },
        {unit: 'px'},
      )
      if (name === 'Price') {
        // `opacity` and `transform` belong to the price's own reveal.
        target.style.removeProperty('translate')
        target.style.removeProperty('opacity')
      } else if (name === 'Artist') {
        target.style.opacity = String(v.opacity)
      }
    })
    objects.push(object as never)
  }
  return objects
}

/** How much to shrink a record when the shelf isn't the designed number across. */
const fit = (columns: number, designed: number) => {
  const across = Math.round(columns)
  const rows = (count: number) => Math.ceil(records.length / count)
  return Math.min(designed / across, rows(designed) / rows(across))
}

/** The shop around the records: layout, background, a heading, a grade. */
export function addShopProps(
  sheet: ISheet,
  shell: DemoShell,
  frame: HTMLElement,
) {
  sheet
    .object('Page / Layout', {
      columns: num(4, 1, 8, 'columns (wide)'),
      columnsPortrait: num(2, 1, 4, 'columns (tall)'),
      gap: num(0, 0, 80),
      top: num(0, 0, 400, 'space above'),
    })
    .onValuesChange((v) =>
      setVars(frame, {
        '--columns': Math.round(v.columns),
        '--columns-portrait': Math.round(v.columnsPortrait),
        '--fit': fit(v.columns, 4),
        '--fit-portrait': fit(v.columnsPortrait, 2),
        '--gap': px(v.gap),
        '--top': px(v.top),
      }),
    )
  sheet
    .object('Page / Background', {
      background: colour('#ffc91f'),
      fadeTo: colour('#ff5a24', 1, 'fade to'),
      fadeAmount: num(0, 0, 1),
      angle: num(180, 0, 360, 'fade angle °'),
    })
    .onValuesChange((v) =>
      setVars(shell.root, {
        '--page-bg': v.background,
        '--page-bg2': `color-mix(in srgb, ${v.fadeTo} ${
          v.fadeAmount * 100
        }%, transparent)`,
        '--page-angle': `${v.angle}deg`,
      }),
    )

  // Empty until someone writes something, so the shop looks as it always did.
  frame.insertAdjacentHTML(
    'beforeend',
    '<h2 class="heading"></h2><p class="subheading"></p>',
  )
  for (const [name, selector, design, at] of [
    [
      'Heading',
      '.heading',
      {weight: 700, tracking: -0.04, leading: 1},
      [24, 8],
    ],
    [
      'Subheading',
      '.subheading',
      {weight: 500, tracking: -0.02, leading: 1.2},
      [24, 64],
    ],
  ] as const) {
    const element = frame.querySelector<HTMLElement>(selector)!
    sheet
      .object(`Page / ${name}`, {
        ...textProps({text: '', color: '#14110a', ...design}),
        x: num(at[0], -100, 1180),
        y: num(at[1], -100, 580),
      })
      .onValuesChange((v) => applyText(element, v, {unit: 'px'}))
  }
  addGrade(shell, sheet)
}
