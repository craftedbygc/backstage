import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {
  backdrop,
  css,
  perforate,
  speakerMarkup,
  speakers,
  tagMarkup,
} from './scene'
import state from './state.json'

/**
 * `showPropsOf`: three speakers share one Finish object. Selecting a speaker
 * shows the finish under its own props, and editing or sequencing it there
 * changes the Finish, so the whole range follows.
 *
 * The finish is the lesson, so it holds everything about how the range looks:
 * cabinet, grille, cones, trim, light. A speaker keeps what is its own, its
 * size, shape, place and drivers.
 */
studio.initialize(demoStudio('Shared props', httpVersionsProvider))

const shell = mountDemoShell({
  studio,
  title: 'Shared props',
  description:
    'Select any speaker. Its Details also show the <strong>Finish</strong> that all three share, so repainting one repaints the range.',
  backdrop,
  breakout: 0,
  markup: '<div class="site"><h2></h2><p></p></div>',
  css,
})
const {element: frame} = shell.addFrame(1040, 430)

const project = getProject('Shared props', {state})
const sheet = project.sheet('Range')

const fine = {nudgeMultiplier: 0.01}
const finish = sheet.object('Finish', {
  color: types.rgba({r: 0.95, g: 0.33, b: 0.12, a: 1}),
  gloss: types.number(0.4, {range: [0, 1], ...fine}),
  light: types.number(-0.35, {range: [-1, 1], ...fine}),
  grille: colour('#000000', 1, 'grille colour'),
  grilleMix: num(16, 0, 100, 'cabinet in grille %'),
  cone: colour('#26262a', 1, 'cone colour'),
  trim: colour('#ffffff', 1, 'trim and dial ring'),
  led: colour('#ffffff', 1, 'light colour'),
  depth: num(1, 0, 2, 'edge shading'),
  shadow: num(0.62, 0, 1, 'floor shadow'),
})

finish.onValuesChange((v) => {
  setVars(shell.root, {
    '--finish': v.color,
    '--gloss': v.gloss,
    '--light': v.light,
    '--grille': v.grille,
    '--grille-mix': v.grilleMix,
    '--cone': v.cone,
    '--trim': v.trim,
    '--led': v.led,
    '--depth': v.depth,
    '--shadow': v.shadow,
  })
})

/** Text that follows the finish until it is given a colour of its own. */
const follow = (
  design: Omit<Parameters<typeof textProps>[0], 'color' | 'alpha'>,
) => ({
  ...textProps({...design, color: '#000000', alpha: 0}),
  color: colour('#000000', 0, 'colour (alpha 0 = follows the finish)'),
})
function setText(element: HTMLElement, v: any, opacity?: number) {
  applyText(element, v, {unit: 'px'})
  if (v.color.a === 0) element.style.color = ''
  if (opacity !== undefined) element.style.opacity = String(v.opacity)
}

const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!
sheet
  .object('Page / Title', {
    ...follow({text: 'Tone', weight: 600, tracking: -0.045, leading: 1}),
  })
  .onValuesChange((v) => setText($('.site h2'), v))
sheet
  .object('Page / Subtitle', {
    ...follow({
      text: 'Three sizes. One finish, room to match.',
      weight: 400,
      tracking: -0.01,
      leading: 1.35,
    }),
    width: num(26, 8, 80, 'width (characters)'),
  })
  .onValuesChange((v) => {
    setText($('.site p'), v)
    $('.site p').style.setProperty('--width', String(v.width))
  })

sheet
  .object('Page / Wall', {
    mix: num(52, 0, 100, 'finish in wall %'),
    base: colour('#dcd9d4', 1, 'wall base colour'),
    glow: colour('#ffffff', 1, 'glow base colour'),
    glowMix: num(24, 0, 100, 'finish in glow %'),
    glowHeight: num(62, 10, 150),
    glowY: num(30, -20, 120),
  })
  .onValuesChange((v) =>
    setVars(shell.root, {
      '--wall-mix': v.mix,
      '--wall-base': v.base,
      '--wall-glow': v.glow,
      '--wall-glow-mix': v.glowMix,
      '--wall-glow-h': `${v.glowHeight}%`,
      '--wall-glow-y': `${v.glowY}%`,
    }),
  )
sheet
  .object('Page / Floor', {
    mix: num(62, 0, 100, 'finish in floor %'),
    base: colour('#b9b5ae', 1, 'floor base colour'),
    opacity: num(0.75, 0, 1),
    fade: num(26, 1, 100, 'fade distance %'),
  })
  .onValuesChange((v) =>
    setVars(shell.root, {
      '--floor-mix': v.mix,
      '--floor-base': v.base,
      '--floor-opacity': v.opacity,
      '--floor-fade': v.fade,
    }),
  )
addGrade(shell, sheet)

speakers.forEach(({name, price, x, width, height}, i) => {
  const element = document.createElement('button')
  element.className = 'speaker'
  element.innerHTML = speakerMarkup
  element.setAttribute('aria-label', `Select ${name}`)
  const tag = document.createElement('div')
  tag.className = 'tag'
  tag.innerHTML = tagMarkup(name, price)
  frame.append(element, tag)

  const isLast = i === speakers.length - 1
  const speaker = sheet.object(
    `Speakers / ${name}`,
    {
      x: types.number(x, {range: [-500, 500]}),
      lift: types.number(0, {range: [0, 120]}),
      scale: types.number(1, {range: [0.5, 1.5], ...fine}),
      volume: types.number(0.25, {range: [0, 1], ...fine}),
      width: num(width, 60, 420),
      height: num(height, 80, 520),
      corner: num(0.5, 0, 0.5, 'base roundness'),
      lid: num(0.11, 0, 0.5, 'lid depth'),
      drivers: num(0, 0, 4, 'driver count'),
      driverSize: num(50, 20, 90, 'driver size %'),
      y: num(0, -200, 300, 'height above floor'),
      rotate: num(0, -90, 90),
      opacity: num(1, 0, 1),
    },
    // Linked when the object is made…
    isLast ? undefined : {showPropsOf: [finish]},
  )
  // …or later, for objects you didn't create yourself.
  if (isLast) speaker.showPropsOf([finish])

  // Perforating a sheet is the slow part, so only when the size changes.
  let holes = ''
  speaker.onValuesChange((v) => {
    for (const node of [element, tag]) {
      node.style.setProperty('--x', `${v.x}px`)
    }
    const [w, h] = [Math.round(v.width), Math.round(v.height)]
    const key = `${w}x${h}x${v.lid}`
    if (key !== holes) {
      holes = key
      const grille = Math.round((h - w * 0.11) * 0.87)
      element.style.setProperty('--holes', perforate(w, grille, 1.25))
      element.style.setProperty('--wide-holes', perforate(w, grille, 1.95))
    }
    setVars(element, {
      '--w': `${w}px`,
      '--h': `${h}px`,
      '--lift': v.lift,
      '--scale': v.scale,
      '--volume': v.volume,
      '--radius': v.corner,
      '--lid': v.lid,
      '--driver-size': v.driverSize,
      '--driver-count': Math.max(1, Math.round(v.drivers)),
      '--y': v.y,
      '--rotate': v.rotate,
      '--opacity': v.opacity,
    })
    const count = Math.round(v.drivers)
    element.querySelector<HTMLElement>('.drivers')!.style.display = count
      ? 'flex'
      : ''
    element
      .querySelectorAll<HTMLElement>('.drivers i')
      .forEach((driver, index) => {
        driver.style.display = index < count ? '' : 'none'
      })
  })
  for (const [label, selector, opacity] of [
    ['Name', '.name', undefined],
    ['Price', '.price', 0.6],
  ] as const) {
    const target = tag.querySelector<HTMLElement>(selector)!
    const text = label === 'Name' ? name : price
    sheet
      .object(`Speakers / ${name} / ${label}`, {
        ...follow({text, weight: 500, leading: 18 / 14}),
        ...(opacity !== undefined && {opacity: num(opacity, 0, 1)}),
      })
      .onValuesChange((v) => setText(target, v, opacity))
  }
  element.addEventListener('click', () => studio.setSelection([speaker]))
  studio.onSelectionChange((selection) => {
    element.toggleAttribute('data-selected', selection.includes(speaker))
  })
})

// The floor starts where the speakers stand, wherever the frame ends up.
new ResizeObserver(() => {
  const {y, height} = shell.freeArea()
  const horizon = ((y + height * 0.62) / shell.root.clientHeight) * 100
  shell.root.style.setProperty('--horizon', `${horizon}%`)
}).observe(frame.parentElement!)

void addPlayback(shell, sheet, {loop: true})
