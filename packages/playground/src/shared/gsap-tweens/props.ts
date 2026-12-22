import type {ISheet} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {DemoShell} from '../../kit/demoShell'
import {
  addGrade,
  applyPlace,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {COVERS} from './scene'

/**
 * What a person or an agent can restyle without touching the animation.
 *
 * GSAP writes inline styles on the island's shapes, the faces, the equaliser
 * bars and a few more, so nothing here sets those. Colours and sizes go
 * through CSS variables, and a wrapper carries the island's place.
 */
const px = (n: number) => `${n}px`
const rgb = (c: {r: number; g: number; b: number}) =>
  [c.r, c.g, c.b].map((n) => Math.round(n * 255)).join(' ')

export function addProps(
  sheet: ISheet,
  shell: DemoShell,
  $: (selector: string) => HTMLElement,
) {
  /** A prop object that sets CSS variables on one element. */
  const vars = <T extends Record<string, any>>(
    name: string,
    selector: string,
    props: T,
    map: (v: any) => Record<`--${string}`, string | number>,
  ) =>
    sheet
      .object(name, props)
      .onValuesChange((v) =>
        setVars(selector === 'root' ? shell.root : $(selector), map(v)),
      )

  /** A line of text. `text` is left out for numbers GSAP counts. */
  const text = (
    name: string,
    selector: string,
    design: Parameters<typeof textProps>[0],
  ) => {
    const element = $(selector)
    sheet
      .object(name, textProps(design))
      .onValuesChange((v) => applyText(element, v, {unit: 'px'}))
  }

  vars(
    'Phone',
    '.phone',
    {
      bezel: num(26, 0, 90),
      radius: num(196, 0, 320, 'body radius'),
      screenRadius: num(170, 0, 320),
      top: num(34, -200, 400),
      side: num(20, 0, 300, 'side margin'),
      body: colour('#050506'),
      rim: colour('#8d877e', 1, 'outer rim'),
      highlight: colour('#fffdf9'),
      frame: colour('#c9c2b7'),
      frameShade: colour('#7a746b'),
      edge: colour('#1b1a19', 1, 'inner edge'),
      buttons: colour('#d9d5cd'),
      shadow: colour('#4a3422', 0.5),
    },
    (v) => ({
      '--bezel': px(v.bezel),
      '--radius': px(v.radius),
      '--screen-r': px(v.screenRadius),
      '--top': px(v.top),
      '--side': px(v.side),
      '--body': v.body.toString(),
      '--rim-dark': v.rim.toString(),
      '--rim-light': v.highlight.toString(),
      '--frame': v.frame.toString(),
      '--frame-shade': v.frameShade.toString(),
      '--edge': v.edge.toString(),
      '--buttons': v.buttons.toString(),
      '--drop': v.shadow.toString(),
    }),
  )

  vars(
    'Wallpaper',
    '.screen',
    {
      top: colour('#ff7a3c'),
      upper: colour('#ff4a1c'),
      lower: colour('#c81d10'),
      bottom: colour('#7c0a0c'),
      angle: num(180, 0, 360, 'gradient angle °'),
      upperAt: num(420, 0, 1900),
      lowerAt: num(900, 0, 1900),
      corner: colour('#ffb27a', 1, 'corner glow'),
      sunCore: colour('#fff3d6'),
      sunGlow: colour('#ffd282', 0.75),
      sunSize: num(420, 0, 1200),
      sunY: num(420, -200, 1500),
      ribbing: num(1, 0, 3),
      ribPitch: num(62, 30, 400, 'rib spacing'),
      shade: colour('#460600', 0.85, 'dim colour'),
    },
    (v) => ({
      '--wall-1': v.top.toString(),
      '--wall-2': v.upper.toString(),
      '--wall-3': v.lower.toString(),
      '--wall-4': v.bottom.toString(),
      '--angle': `${v.angle}deg`,
      '--mid-at': px(v.upperAt),
      '--low-at': px(v.lowerAt),
      '--corner': v.corner.toString(),
      '--sun-core': v.sunCore.toString(),
      '--sun-mid': v.sunGlow.toString(),
      '--sun-size': px(v.sunSize),
      '--sun-y': px(v.sunY),
      '--rib': v.ribbing,
      '--rib-pitch': px(v.ribPitch),
      '--shade': v.shade.toString(),
    }),
  )

  vars(
    'Status bar',
    '.status',
    {
      iconColor: colour('#ffffff'),
      iconScale: num(1, 0.3, 3),
      sides: num(92, 0, 400, 'side margin'),
      top: num(48, 0, 400),
    },
    (v) => ({
      '--icons': v.iconColor.toString(),
      '--icon-scale': v.iconScale,
      '--status-x': px(v.sides),
      '--status-y': px(v.top),
    }),
  )
  text('Status bar / Carrier', '.carrier', {
    text: 'Fjord 5G',
    color: '#ffffff',
    weight: 600,
    tracking: -0.02,
    leading: 1,
  })

  vars('Clock', '.clock', {top: num(182, 0, 800)}, (v) => ({
    '--clock-top': px(v.top),
  }))
  text('Clock / Date', '.date', {
    text: 'Tuesday 22 December',
    color: '#ffffff',
    weight: 600,
    tracking: -0.02,
    leading: 1,
  })
  text('Clock / Time', '.time', {
    text: '9:41',
    color: '#ffffff',
    weight: 600,
    tracking: -0.065,
    leading: 0.92,
  })

  // The island's place lives on a wrapper, so GSAP keeps its own transform.
  const dock = $('.dock')
  const blur = document.querySelector('#merge feGaussianBlur')!
  sheet
    .object('Island', {
      x: num(0, -600, 600),
      y: num(0, -100, 900),
      scale: num(1, 0.2, 3),
      rotate: num(0, -180, 180),
      opacity: num(1, 0, 1),
      top: num(24, 0, 400, 'distance from top'),
      fill: colour('#000000'),
      softness: num(13, 0, 30, 'edge softness'),
      shadow: colour('#3c0600', 0.32),
      shadowBlur: num(34, 0, 120),
      shadowY: num(26, -40, 120),
    })
    .onValuesChange((v) => {
      applyPlace(dock, {...v, blur: 0}, {unit: 'px'})
      blur.setAttribute('stdDeviation', String(v.softness))
      setVars(dock, {
        '--island-top': px(v.top),
        '--island': v.fill.toString(),
        '--drop': v.shadow.toString(),
        '--drop-blur': px(v.shadowBlur),
        '--drop-y': px(v.shadowY),
      })
    })
  vars(
    'Island / Lens',
    '.dock',
    {
      color: colour('#2a3a78', 1, 'lens colour'),
      glint: colour('#96beff', 0.85),
      ring: colour('#101116'),
      size: num(36, 0, 90),
      x: num(98, 0, 300),
      y: num(34, 0, 80),
    },
    (v) => ({
      '--lens': v.color.toString(),
      '--lens-glint': v.glint.toString(),
      '--lens-ring': v.ring.toString(),
      '--lens-size': px(v.size),
      '--lens-x': px(v.x),
      '--lens-y': px(v.y),
    }),
  )

  text('Island / Music / Title', '.title', {
    text: 'Totality',
    color: '#ffffff',
    weight: 600,
    tracking: -0.045,
    leading: 1,
  })
  text('Island / Music / Artist', '.artist', {
    text: 'Ines Varga',
    color: '#97928d',
    weight: 500,
    tracking: -0.64 / 38,
    leading: 1,
  })
  text('Island / Music / Elapsed', '.elapsed', {
    text: '1:12',
    color: '#97928d',
    weight: 500,
    tracking: -0.64 / 28,
    leading: 36 / 28,
  })
  text('Island / Music / Remaining', '.remaining', {
    text: '−2:46',
    color: '#97928d',
    weight: 500,
    tracking: -0.64 / 28,
    leading: 36 / 28,
  })
  vars(
    'Island / Equaliser',
    '.bars',
    {
      top: colour('#ffd9a0'),
      bottom: colour('#ff7a2f'),
      width: num(14, 2, 24, 'bar width'),
      gap: num(24, 4, 40, 'bar spacing'),
      radius: num(7, 0, 20),
    },
    (v) => ({
      '--bar-top': v.top.toString(),
      '--bar-bottom': v.bottom.toString(),
      '--bar-w': px(v.width),
      '--bar-gap': px(v.gap),
      '--bar-r': px(v.radius),
    }),
  )
  vars(
    'Island / Progress',
    '.scrub',
    {
      track: colour('#35322f'),
      fill: colour('#ffffff'),
      radius: num(6, 0, 6),
    },
    (v) => ({
      '--scrub-track': v.track.toString(),
      '--scrub-fill': v.fill.toString(),
      '--scrub-r': px(v.radius),
    }),
  )

  vars(
    'Island / Ride',
    '.ride',
    {
      accent: colour('#ffc400', 1, 'progress and plate'),
      road: colour('#35322f'),
      roadHeight: num(10, 2, 20),
      car: colour('#ffffff'),
      carGlass: colour('#15161a'),
      pin: colour('#ffffff'),
      plateRadius: num(13, 0, 31),
    },
    (v) => ({
      '--accent': v.accent.toString(),
      '--road': v.road.toString(),
      '--road-h': px(v.roadHeight),
      '--car': v.car.toString(),
      '--car-glass': v.carGlass.toString(),
      '--pin': v.pin.toString(),
      '--plate-r': px(v.plateRadius),
    }),
  )
  // GSAP counts the number, so this styles the line and sets only the unit.
  const minutes = $('.minutes')
  const unit = $('.unit')
  const {text: _, ...minutesProps} = textProps({
    text: '',
    color: '#ffffff',
    weight: 600,
    tracking: -0.05,
    leading: 1,
  })
  sheet
    .object('Island / Ride / Minutes', {
      unit: types.string(' min', {label: 'unit after the number'}),
      ...minutesProps,
    })
    .onValuesChange((v) => {
      applyText(minutes, {...v, text: minutes.textContent ?? ''}, {unit: 'px'})
      if (unit.textContent !== v.unit) unit.textContent = v.unit
    })
  text('Island / Ride / Pickup', '.pickup', {
    text: 'Pick-up, Quay Street',
    color: '#97928d',
    weight: 500,
    tracking: -0.64 / 30,
    leading: 1,
  })
  text('Island / Ride / Plate', '.plate', {
    text: 'KV 408',
    color: '#15161a',
    weight: 700,
    leading: 62 / 34,
  })

  vars(
    'Island / Timer',
    '.timer',
    {color: colour('#ff9c2a'), thickness: num(7, 1, 14)},
    (v) => ({'--timer': v.color.toString(), '--timer-w': px(v.thickness)}),
  )
  text('Island / Timer / Count', '.count', {
    text: '0:42',
    color: '#ff9c2a',
    weight: 600,
    tracking: -0.03,
    leading: 1,
  })
  vars(
    'Island / Transfer',
    '.transfer',
    {color: colour('#4fd6ff'), thickness: num(7, 1, 14)},
    (v) => ({
      '--transfer': v.color.toString(),
      '--transfer-w': px(v.thickness),
    }),
  )

  vars(
    'Page / Background',
    'root',
    {
      background: colour('#cfc9c0'),
      glow: colour('#f7f4ef'),
      glowX: num(50, 0, 100),
      glowY: num(0, -50, 150),
    },
    (v) => ({
      '--page-bg': v.background.toString(),
      '--page-glow': v.glow.toString(),
      '--page-x': `${v.glowX}%`,
      '--page-y': `${v.glowY}%`,
    }),
  )
  addGrade(shell, sheet)

  // The album art lives on `Album cover`, which this adds to.
  return {
    coverProps: {
      art: types.stringLiteral('eclipse', {
        eclipse: 'Eclipse',
        bloom: 'Bloom',
        contour: 'Contour',
        fluted: 'Fluted',
        orb: 'Orb',
      } as Record<keyof typeof COVERS, string>),
      radius: num(46, 0, 98),
      size: num(196, 60, 300),
      x: num(40, -100, 400),
      y: num(40, -100, 300),
      focus: num(50, 0, 100, 'image position x %'),
      glowColor: colour('#ff8c3c'),
    },
    applyCover(v: any) {
      const image = $('.cover img') as HTMLImageElement
      const url = COVERS[v.art as keyof typeof COVERS]
      if (!image.src.endsWith(url.split('/').pop()!.split('?')[0]))
        image.src = url
      setVars($('.cover'), {
        '--art-r': px(v.radius),
        '--art-size': px(v.size),
        '--art-x': px(v.x),
        '--art-y': px(v.y),
        '--art-focus': `${v.focus}%`,
        '--glow-rgb': rgb(v.glowColor),
      })
    },
  }
}
