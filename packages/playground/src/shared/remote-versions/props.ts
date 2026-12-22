import type {ISheet} from '@unseenco/backstage'
import {applyText, colour, num, setVars, textProps} from '../../kit/props'

/**
 * The bottle, part by part. `Bottle` keeps what saved versions hold (place,
 * fill, tint); everything about how the glass, liquid, cap and label look is
 * here, one object for each.
 */
export function addBottleParts(
  sheet: ISheet,
  $: (selector: string) => HTMLElement,
) {
  const bottle = $('.bottle')
  const vars =
    (map: (v: any) => Record<`--${string}`, string | number>) => (v: any) =>
      setVars(bottle, map(v))
  const px = (n: number) => `${n}px`

  sheet
    .object('Bottle / Glass', {
      width: num(236, 90, 520),
      height: num(400, 160, 700),
      radius: num(34, 0, 120, 'corner radius'),
      wall: num(17, 0, 60, 'wall (sides)'),
      wallTop: num(16, 0, 60, 'wall (top)'),
      floor: num(26, 0, 100, 'wall (base)'),
      cavityRadius: num(20, 0, 100),
      tintAmount: num(24, 0, 100, 'tint %'),
      glassColor: colour('#061a11', 0.6),
      cavity: colour('#02120a', 0.4, 'inner colour'),
      rim: colour('#ffffff', 0.42, 'edge light'),
      shine: num(1, 0, 1, 'reflections'),
      shadow: colour('#000a05', 0.75),
    })
    .onValuesChange(
      vars((v) => ({
        '--w': px(v.width),
        '--h': px(v.height),
        '--glass-r': px(v.radius),
        '--wall': px(v.wall),
        '--wall-top': px(v.wallTop),
        '--floor': px(v.floor),
        '--cavity-r': px(v.cavityRadius),
        '--glass-tint': `${v.tintAmount}%`,
        '--glass-color': v.glassColor.toString(),
        '--cavity': v.cavity.toString(),
        '--rim': v.rim.toString(),
        '--shine': v.shine,
        '--drop': v.shadow.toString(),
      })),
    )

  sheet
    .object('Bottle / Liquid', {
      glow: num(45, 0, 100, 'glow %'),
      shade: num(88, 0, 100, 'depth shade %'),
      surface: colour('#ffffff', 0.75, 'surface line'),
      surfaceHeight: num(3, 0, 20),
      causticGlow: num(0.75, 0, 1, 'light pool'),
      causticBlur: num(8, 0, 40),
      causticSpread: num(40, 0, 200),
      causticHeight: num(60, 0, 200),
    })
    .onValuesChange(
      vars((v) => ({
        '--liquid-glow': `${v.glow}%`,
        '--liquid-shade': `${v.shade}%`,
        '--surface': v.surface.toString(),
        '--surface-h': px(v.surfaceHeight),
        '--caustic': v.causticGlow,
        '--caustic-blur': px(v.causticBlur),
        '--caustic-spread': px(v.causticSpread),
        '--caustic-h': px(v.causticHeight),
      })),
    )

  sheet
    .object('Bottle / Cap', {
      width: num(94, 20, 236),
      height: num(88, 10, 260),
      radius: num(9, 0, 47),
      sheen: colour('#8fa598'),
      color: colour('#4a7a5a', 1, 'recolour'),
      amount: num(0, 0, 1, 'recolour amount'),
    })
    .onValuesChange(
      vars((v) => ({
        '--cap-w': px(v.width),
        '--cap-h': px(v.height),
        '--cap-r': px(v.radius),
        '--cap-sheen': v.sheen.toString(),
        '--cap-color': v.color.toString(),
        '--cap-amount': v.amount,
        '--cap-blend': v.amount > 0 ? 'block' : 'none',
      })),
    )

  sheet
    .object('Bottle / Neck', {
      width: num(64, 10, 200),
      height: num(20, 0, 120),
      shine: colour('#e4f1e8'),
    })
    .onValuesChange(
      vars((v) => ({
        '--neck-w': px(v.width),
        '--neck-h': px(v.height),
        '--neck-shine': v.shine.toString(),
      })),
    )

  sheet
    .object('Bottle / Label', {
      top: num(118, 0, 340),
      gap: num(3, 0, 30),
      padding: num(0, 0, 60),
      inset: num(0, 0, 100, 'side inset'),
      radius: num(0, 0, 60),
      plate: colour('#f4fbee', 0, 'plate colour'),
    })
    .onValuesChange(
      vars((v) => ({
        '--label-top': px(v.top),
        '--label-gap': px(v.gap),
        '--label-pad': px(v.padding),
        '--label-inset': px(v.inset),
        '--label-r': px(v.radius),
        '--plate': v.plate.toString(),
      })),
    )

  for (const [name, selector, design] of [
    [
      'Brand',
      '.brand',
      {text: 'Vert', weight: 500, tracking: -0.07, leading: 0.9},
    ],
    [
      'Line 1',
      '.line1',
      {text: 'Eau de parfum', weight: 500, leading: 14 / 10.5},
    ],
    ['Line 2', '.line2', {text: '100 ml', weight: 500, leading: 14 / 10.5}],
  ] as const) {
    const element = $(selector)
    sheet
      .object(
        `Bottle / Label / ${name}`,
        textProps({color: '#04160c', ...design}),
      )
      .onValuesChange((v) => applyText(element, v, {unit: 'px'}))
  }
}
