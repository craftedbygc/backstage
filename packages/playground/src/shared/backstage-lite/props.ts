import {types} from '@unseenco/backstage/core-lite'
import type {ISheet, ISheetObject} from '@unseenco/backstage/core-lite'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import type {DemoShell} from '../../kit/demoShell'

/**
 * Everything about the page beyond the card's own values, one object for each
 * thing you would point at. Lite has no sequencer, so these are all plain
 * values: they save into the file and each variant can override them.
 */
const px = (n: number) => `${n}px`

/** Text that follows the page's ink or the engraving until given a colour. */
const follow = (
  design: Omit<Parameters<typeof textProps>[0], 'color' | 'alpha'>,
) => ({
  ...textProps({...design, color: '#000000', alpha: 0}),
  color: colour('#000000', 0, 'colour (alpha 0 = page default)'),
})
function setText(element: HTMLElement, v: any) {
  applyText(element, v, {unit: 'px'})
  if (v.color.a === 0) element.style.color = ''
}

export function addPageProps(
  sheet: ISheet,
  shell: DemoShell,
  $: (selector: string) => HTMLElement,
  frame: HTMLElement,
  card: ISheetObject<any>,
) {
  /** Style only: the words belong to the object that already holds them. */
  const styleOf = (
    name: string,
    selector: string,
    design: Omit<Parameters<typeof textProps>[0], 'color' | 'alpha' | 'text'>,
  ) => {
    const {text: _, ...props} = follow({...design, text: ''})
    sheet.object(name, props).onValuesChange((v) => {
      const element = $(selector)
      setText(element, {...v, text: element.textContent ?? ''})
    })
  }
  const textOf = (
    name: string,
    selector: string,
    design: Parameters<typeof follow>[0],
  ) =>
    sheet
      .object(name, follow(design))
      .onValuesChange((v) => setText($(selector), v))

  sheet
    .object('Card / Shape', {
      width: num(860, 400, 1100),
      cardHeight: num(542, 250, 760),
      radius: num(40, 0, 160, 'corner radius'),
      grain: num(0.34, 0, 1, 'brushing'),
      rim: num(1, 0, 1, 'edge light'),
      emboss: num(1, 0, 2, 'engraving depth'),
    })
    .onValuesChange((v) =>
      setVars(frame, {
        '--card-w': px(v.width),
        '--card-h': px(v.cardHeight),
        '--radius': px(v.radius),
        '--grain': v.grain,
        '--rim': v.rim,
        '--emboss': v.emboss,
      }),
    )
  sheet
    .object('Card / Disc', {
      visible: types.boolean(true),
      size: num(778, 200, 1400),
      x: num(372, -400, 900),
      y: num(-118, -600, 600),
      lathe: num(1, 0, 3, 'turned grooves'),
      rings: num(1, 0, 1, 'ring lines'),
    })
    .onValuesChange((v) => {
      $('.disc').style.display = v.visible ? '' : 'none'
      setVars($('.disc'), {
        '--disc-size': px(v.size),
        '--disc-x': px(v.x),
        '--disc-y': px(v.y),
        '--lathe': v.lathe,
        '--rings': v.rings,
      })
    })
  textOf('Card / Logo', '.logo', {
    text: 'Ballast',
    weight: 800,
    tracking: -0.06,
    leading: 1,
  })
  styleOf('Card / Name', '.name', {weight: 600, tracking: -0.01, leading: 1})
  styleOf('Card / Weight', '.weight', {weight: 600, leading: 1})
  const chipObject = sheet.object('Card / Chip', {
    x: num(50, -100, 700),
    y: num(208, -100, 500),
    width: num(118, 20, 300),
    line: num(2.4, 0.5, 8, 'line weight'),
    shade: num(0.9, 0, 1.3, 'brightness'),
    rotate: num(0, -180, 180),
    opacity: num(1, 0, 1),
  })
  // The chip is cut from the same metal, a touch darker.
  const paintChip = () => {
    const {metal} = card.value
    const {shade} = chipObject.value
    $('.card').style.setProperty(
      '--chip',
      [metal.r, metal.g, metal.b]
        .map((c) => Math.round(c * shade * 255))
        .join(' '),
    )
  }
  card.onValuesChange(paintChip)
  chipObject.onValuesChange((v) => {
    const chip = $('.chip')
    setVars(chip, {
      '--chip-x': px(v.x),
      '--chip-y': px(v.y),
      '--chip-w': px(v.width),
      '--chip-line': v.line,
    })
    chip.style.rotate = v.rotate ? `${v.rotate}deg` : ''
    chip.style.opacity = v.opacity === 1 ? '' : String(v.opacity)
    paintChip()
  })
  sheet
    .object('Card / Contactless', {
      x: num(196, -100, 700),
      y: num(224, -100, 500),
      width: num(44, 10, 200),
      line: num(4.5, 0.5, 12, 'line weight'),
      opacity: num(1, 0, 1),
    })
    .onValuesChange((v) => {
      const waves = $('.waves')
      setVars(waves, {
        '--waves-x': px(v.x),
        '--waves-y': px(v.y),
        '--waves-w': px(v.width),
        '--waves-line': v.line,
      })
      waves.style.opacity = v.opacity === 1 ? '' : String(v.opacity)
    })

  sheet
    .object('Light / Page glow', {
      x: num(30, -50, 150),
      y: num(34, -50, 150),
      width: num(62, 10, 200),
      height: num(78, 10, 200),
    })
    .onValuesChange((v) =>
      setVars(document.documentElement, {
        '--pool-x': `${v.x}%`,
        '--pool-y': `${v.y}%`,
        '--pool-w': `${v.width}%`,
        '--pool-h': `${v.height}%`,
      }),
    )
  sheet
    .object('Light / Shadow', {
      opacity: num(0.62, 0, 1),
      blur: num(38, 0, 120),
      sheen: num(1, 0, 1, 'sheen on the card'),
    })
    .onValuesChange((v) => {
      setVars(frame, {
        '--shadow': v.opacity,
        '--shadow-blur': px(v.blur),
        '--sheen': v.sheen,
      })
    })

  styleOf('Page / Headline', '.headline', {
    weight: 800,
    tracking: -0.075,
    leading: 0.8,
  })
  textOf('Page / Brand', '.bank b', {
    text: 'Ballast',
    weight: 800,
    tracking: -0.055,
    leading: 1,
  })
  textOf('Page / Tagline', '.bank span', {
    text: 'Current accounts, held in full',
    weight: 500,
    tracking: -0.015,
    leading: 1,
  })
  sheet
    .object('Page / State file', {
      visible: types.boolean(true),
      opacity: num(1, 0, 1),
      x: num(0, -600, 600),
      y: num(0, -600, 400),
    })
    .onValuesChange((v) => {
      const file = $('.file')
      file.style.display = v.visible ? '' : 'none'
      setVars(file, {
        '--file-opacity': v.opacity,
        '--file-x': px(v.x),
        '--file-y': px(v.y),
      })
    })
  addGrade(shell, sheet)
}
