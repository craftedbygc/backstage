import type {ISheet} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {DemoShell} from '../../kit/demoShell'
import {applyText, colour, num, setVars, textProps} from '../../kit/props'
import {tags} from './scene'

/** Every line the page says, in the order it is scrolled past. */
const lines = [
  {
    name: 'Name headline',
    selector: '[data-copy="Name"] h2',
    text: 'Ocelli 35',
    color: '#f4f3f0',
    weight: 500,
    tracking: -0.055,
    leading: 0.92,
  },
  {
    name: 'Name tagline',
    selector: '[data-copy="Name"] p',
    text: 'A 35 mm lens that opens to f/1.2 and stays sharp in the corners.',
    color: '#a3a3a8',
    weight: 400,
    tracking: -0.01,
    leading: 1.42,
  },
  {
    name: 'Scroll hint',
    selector: '.hint',
    text: 'Scroll to take it apart',
    color: '#6d6d73',
    weight: 400,
    leading: 1.4,
  },
  {
    name: 'Grip headline',
    selector: '[data-copy="Grip"] h3',
    text: '72 ribs,\ncut one at a time.',
    color: '#f4f3f0',
    weight: 500,
    tracking: -0.04,
    leading: 1,
  },
  {
    name: 'Grip copy',
    selector: '[data-copy="Grip"] p',
    text: 'The focus ring starts as a solid bar. A quarter turn takes it from half a metre to infinity.',
    color: '#a3a3a8',
    weight: 400,
    tracking: -0.01,
    leading: 1.42,
  },
  {
    name: 'Glass headline',
    selector: '[data-copy="Glass"] h3',
    text: 'Six pieces of glass.',
    color: '#f4f3f0',
    weight: 500,
    tracking: -0.04,
    leading: 1,
  },
  {
    name: 'Glass copy',
    selector: '[data-copy="Glass"] p',
    text: 'Each coating cancels one colour of flare. What you see is what it sends back.',
    color: '#a3a3a8',
    weight: 400,
    tracking: -0.01,
    leading: 1.42,
  },
  {
    name: 'Aperture copy',
    selector: '[data-copy="Aperture"] p',
    text: 'Eleven blades. The hole stays round down to f/8.',
    color: '#a3a3a8',
    weight: 400,
    tracking: -0.01,
    leading: 1.42,
  },
  {
    name: 'Order headline',
    selector: '[data-copy="Order"] h2',
    text: 'Ocelli 35',
    color: '#f4f3f0',
    weight: 500,
    tracking: -0.055,
    leading: 0.92,
  },
  {
    name: 'Order copy',
    selector: '[data-copy="Order"] p',
    text: '£1,490. Built in batches of forty. The next one ships in March.',
    color: '#a3a3a8',
    weight: 400,
    tracking: -0.01,
    leading: 1.42,
  },
] as const

/** The words, the labels and the order button: everything that is not the lens. */
export function addPageObjects(shell: DemoShell, sheet: ISheet) {
  const $ = (selector: string) =>
    shell.root.querySelector<HTMLElement>(selector)!

  for (const {name, selector, ...design} of lines) {
    const element = $(selector)
    sheet
      .object(`Page / ${name}`, textProps(design))
      .onValuesChange((v) => applyText(element, v))
  }

  // The f-number is a readout the lens drives, so only the `f/` in front of
  // it is words. The rest of the type is set here.
  const stop = $('.stop')
  const {text: _, ...readout} = textProps({
    text: '',
    color: '#f4f3f0',
    weight: 300,
    tracking: -0.07,
    leading: 0.8,
  })
  sheet
    .object('Page / Aperture readout', {
      ...readout,
      prefix: types.string('f/'),
      prefixColor: colour('#77777d'),
    })
    .onValuesChange((v) => {
      // Its text is the number, which the lens writes: leave it as it is.
      applyText(stop, {...v, text: stop.textContent ?? ''})
      stop.querySelector('i')!.textContent = v.prefix
      setVars(stop, {'--prefix': v.prefixColor})
    })

  const order = $('.order')
  sheet
    .object('Page / Order button', {
      ...textProps({
        text: 'Order yours',
        color: '#0a0a0b',
        weight: 500,
        leading: 1,
      }),
      background: colour('#f4f3f0'),
      radius: num(99, 0, 99),
    })
    .onValuesChange((v) => {
      applyText(order, v)
      setVars(order, {'--button': v.background, '--radius': `${v.radius}px`})
    })

  // Labels that stand over each part once the lens is apart.
  const {
    text: __,
    leading,
    x,
    y,
    rotate,
    opacity,
    blur,
    ...type
  } = textProps({
    text: '',
    color: '#d8d7d3',
    weight: 400,
    leading: 1.2,
  })
  void [__, leading, x, y, rotate, opacity, blur]
  const labels = Array.from(shell.page.querySelectorAll<HTMLElement>('.tag'))
  const style = sheet.object('Labels', {
    ...type,
    line: colour('#ffffff', 0.55, 'stem colour'),
    stem: num(1, 0, 3, 'stem length ×'),
  })
  style.onValuesChange(({line, stem, ...v}) => {
    for (const label of labels) {
      const text = label.querySelector('b')!
      applyText(text, {
        ...v,
        text: text.textContent ?? '',
        leading: 1.2,
        x: 0,
        y: 0,
        rotate: 0,
        opacity: 1,
        blur: 0,
      })
    }
    setVars(shell.page.querySelector<HTMLElement>('.tags')!, {
      '--line': line,
      '--stem-scale': stem,
    })
  })
  Object.keys(tags).forEach((part, i) => {
    sheet
      .object(`Labels / ${part}`, {
        text: types.string(tags[part]),
        show: types.boolean(true),
      })
      .onValuesChange((v) => {
        labels[i].querySelector('b')!.textContent = v.text
        labels[i].style.display = v.show ? '' : 'none'
      })
  })
}
