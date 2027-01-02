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

const patterns = {
  none: () => '',
  dots: (c: string, s: number) =>
    `radial-gradient(circle, ${c} 1.3px, transparent 1.6px) 0 0 / ${s}px ${s}px`,
  grid: (c: string, s: number) =>
    `linear-gradient(${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px`,
  lines: (c: string, s: number) =>
    `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${s}px)`,
}

/**
 * What is around the cards. The table's own colour and light are sheet props
 * (see Cards.tsx); these objects paint over and around them, and are the ones
 * Studio's AI tools can reach.
 */
export function addPage(shell: DemoShell, sheet: ISheet) {
  const background = sheet.object('Page / Background', {
    fill: num(0, 0, 1, 'fill amount'),
    colors: types.gradient([
      {color: '#2a1450', at: 0},
      {color: '#05030a', at: 1},
    ]),
    angle: num(180, -180, 360, 'angle °'),
    pattern: types.compound({
      kind: types.stringLiteral('none', {
        none: 'None',
        dots: 'Dots',
        grid: 'Grid',
        lines: 'Lines',
      }),
      color: colour('#ffffff', 0.12),
      size: num(24, 6, 120),
    }),
  })
  background.onValuesChange((v) => {
    const amount = `${+(v.fill * 100).toFixed(1)}%`
    // As text a gradient is `#2a1450 0%, #05030a 100%`. Its stops can be read too.
    const colors = v.colors.map(
      ({color, at}) =>
        `color-mix(in oklab, ${color} ${amount}, transparent) ${at * 100}%`,
    )
    const layers = [
      patterns[v.pattern.kind](String(v.pattern.color), v.pattern.size),
      v.fill > 0 && `linear-gradient(${v.angle}deg, ${colors})`,
    ]
    shell.root.style.setProperty(
      '--fill',
      layers.filter(Boolean).join(', ') || 'none',
    )
  })

  const light = sheet.object('Page / Light', {
    strength: num(1, 0, 3, 'strength ×'),
    x: num(50, -50, 150, 'x %'),
    y: num(34, -50, 150, 'y %'),
    width: num(1, 0.2, 3, 'width ×'),
    height: num(1, 0.2, 3, 'height ×'),
  })
  light.onValuesChange((v) =>
    setVars(shell.root, {
      '--strength': v.strength,
      '--spot-x': `${v.x}%`,
      '--spot-y': `${v.y}%`,
      '--spot-w': v.width,
      '--spot-h': v.height,
    }),
  )

  // Empty until it is given words.
  const heading = sheet.object(
    'Page / Heading',
    textProps({
      text: '',
      color: '#f1efe9',
      weight: 600,
      tracking: -0.03,
      leading: 1.05,
    }),
  )
  heading.onValuesChange((v) =>
    applyText(shell.root.querySelector<HTMLElement>('.heading')!, v),
  )

  addGrade(shell, sheet)
}
