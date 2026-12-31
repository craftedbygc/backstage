/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {controls} from '@unseenco/backstage/controls'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {hsvToRgb, rgbToHsv} from './color'
import {createControl} from './index'
import type {ControlElement} from './index'

let n = 0

async function setup() {
  const project = getProject(`Elements ${n++}`, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      sheetsById: {},
      revisionHistory: [],
    } as $IntentionalAny,
  })
  await project.ready
  const orb = project.sheet('Hero').object('Orb', {
    size: types.number(0.5, {range: [0, 2]}),
    angle: types.number(Math.PI, {display: 'degrees', precision: 1}),
    color: types.rgba({r: 1, g: 0, b: 0, a: 0.5}, {label: 'Tint'}),
    shape: types.stringLiteral('ball', {ball: 'Ball', cube: 'Cube'}),
    side: types.stringLiteral('a', {a: 'A', b: 'B'}, {as: 'switch'}),
    isSpinning: true,
    title: 'Orb',
    sky: types.gradient([
      {color: '#f00', at: 0},
      {color: '#00f', at: 1},
    ]),
    position: {x: 0, y: 0},
    photo: types.image(''),
  })
  const panel = controls([orb.props])
  const show = (name: string) => {
    const field = panel.fields.find((one) => one.name === name)!
    const element = createControl(field)!
    document.body.append(element)
    return {field, element, ...within(element)}
  }
  return {orb, panel, show}
}

const within = (element: ControlElement) => {
  const find = <T extends HTMLElement = HTMLInputElement>(selector: string) =>
    element.shadowRoot!.querySelector<T>(selector)!
  return {
    find,
    canReset: () => find('.reset').hasAttribute('data-shown'),
  }
}

const tick = () => getCoreTicker().tick()
const enter = (input: HTMLInputElement, value: string, event = 'input') => {
  input.value = value
  input.dispatchEvent(new Event(event))
}
const press = (input: HTMLElement, key: string, options = {}) =>
  input.dispatchEvent(new KeyboardEvent('keydown', {key, ...options}))

afterEach(() => document.body.replaceChildren())

describe('controls for visitors', () => {
  test('a number: slider, keys, typing and reset', async () => {
    const {orb, show} = await setup()
    const {find, canReset} = show('size')
    const slider = find('input[type=range]')
    const text = find('input[type=text]')
    expect([slider.value, text.value, canReset()]).toEqual([
      '0.5',
      '0.5',
      false,
    ])

    enter(slider, '1.2345')
    tick()
    expect([orb.value.size, text.value, canReset()]).toEqual([
      1.23,
      '1.23',
      true,
    ])

    press(slider, 'ArrowRight')
    expect(orb.value.size).toBe(1.24)
    press(slider, 'ArrowLeft', {shiftKey: true})
    expect(orb.value.size).toBe(1.14)

    enter(text, '1,5')
    expect(orb.value.size).toBe(1.14)
    press(text, 'Enter')
    expect(orb.value.size).toBe(1.5)
    enter(text, 'nonsense')
    text.dispatchEvent(new Event('blur'))
    expect([orb.value.size, text.value]).toEqual([1.5, '1.5'])

    // Near enough to the original value to be it.
    enter(slider, '0.503')
    tick()
    expect([orb.value.size, canReset()]).toEqual([0.5, false])
  })

  test('a number in degrees', async () => {
    const {orb, show} = await setup()
    const {find} = show('angle')
    const text = find('input[type=text]')
    expect(text.value).toBe('180')
    enter(text, '90')
    press(text, 'Enter')
    expect(orb.value.angle).toBeCloseTo(Math.PI / 2)
  })

  test('a colour', async () => {
    const {orb, show} = await setup()
    const {field, find, canReset} = show('color')
    const picker = find<HTMLElement>('.picker')
    expect(find<HTMLElement>('.value').textContent).toBe('#ff0000 50%')
    expect(picker.hidden).toBe(true)
    find<HTMLElement>('button.cover').click()
    expect(picker.hidden).toBe(false)

    enter(find('.hue'), '240')
    expect(orb.value.color).toMatchObject({r: 0, g: 0, b: 1, a: 0.5})
    enter(find('.alpha'), '100')
    expect(orb.value.color.a).toBe(1)

    // Going through black keeps the hue.
    const area = find<HTMLElement>('.area')
    for (let i = 0; i < 10; i++) press(area, 'ArrowDown', {shiftKey: true})
    tick()
    expect(orb.value.color).toMatchObject({r: 0, g: 0, b: 0})
    press(area, 'ArrowUp', {shiftKey: true})
    expect(orb.value.color.r).toBe(0)
    expect(orb.value.color.b).toBeCloseTo(0.1)

    enter(find('input.hex'), '#0f0', 'change')
    tick()
    expect(orb.value.color).toMatchObject({r: 0, g: 1, b: 0})
    expect(canReset()).toBe(true)
    field.reset()
    tick()
    expect(canReset()).toBe(false)
  })

  test('a gradient', async () => {
    const {orb, show} = await setup()
    const {element, find, canReset} = show('sky')
    const sky = () => `${orb.value.sky}`
    const bar = find<HTMLElement>('.stops')
    const stops = () => Array.from(bar.children) as HTMLElement[]
    expect(find('.cover').getAttribute('aria-label')).toBe('Sky, 2 colours')
    expect(stops().map((stop) => stop.getAttribute('aria-valuetext'))).toEqual([
      '#ff0000 at 0%',
      '#0000ff at 100%',
    ])
    const [add, remove] = Array.from(
      element.shadowRoot!.querySelectorAll<HTMLButtonElement>('.action'),
    )
    expect(remove.disabled).toBe(true)
    add.click()
    expect(sky()).toBe('#ff0000 0%, #7f007f 50%, #0000ff 100%')
    tick()
    expect(canReset()).toBe(true)

    // The new one is selected, and the picker is for it
    enter(find('input.hex'), '#0f0', 'change')
    expect(sky()).toBe('#ff0000 0%, #00ff00 50%, #0000ff 100%')
    enter(find('.hue'), '60')
    expect(sky()).toBe('#ff0000 0%, #ffff00 50%, #0000ff 100%')
    const key = (name: string, options = {}) =>
      press(element.shadowRoot!.activeElement as HTMLElement, name, {
        bubbles: true,
        ...options,
      })
    stops()[1].focus()
    key('ArrowRight')
    key('ArrowRight', {shiftKey: true})
    expect(sky()).toBe('#ff0000 0%, #ffff00 61%, #0000ff 100%')

    // Dragged past the last one and back
    bar.getBoundingClientRect = () => ({left: 0, width: 200}) as DOMRect
    bar.setPointerCapture = () => {}
    // jsdom doesn't call these
    const drag = (type: string, target: HTMLElement, clientX: number) =>
      (bar as $IntentionalAny)[`on${type}`]({
        target,
        clientX,
        button: 0,
        preventDefault() {},
      })
    drag('pointerdown', stops()[0], 0)
    drag('pointermove', bar, 150)
    expect(sky()).toBe('#ffff00 61%, #ff0000 75%, #0000ff 100%')
    expect(element.shadowRoot!.activeElement).toBe(stops()[1])
    drag('pointermove', bar, 20)
    expect(sky()).toBe('#ff0000 10%, #ffff00 61%, #0000ff 100%')
    drag('lostpointercapture', bar, 20)

    key('Delete')
    expect(sky()).toBe('#ffff00 61%, #0000ff 100%')
    drag('pointerdown', bar, 0)
    expect(sky()).toBe('#ffff00 0%, #ffff00 61%, #0000ff 100%')
  })

  test('opening one closes the other', async () => {
    const {show} = await setup()
    const [color, sky] = [show('color'), show('sky')]
    sky.find('.cover').click()
    expect(sky.find('#picker').hidden).toBe(false)
    color.find('.cover').click()
    expect(sky.find('#picker').hidden).toBe(true)
    expect(color.find('#picker').hidden).toBe(false)
  })

  test('a switch, options and text', async () => {
    const {orb, show} = await setup()
    const toggle = show('isSpinning').find('input')
    expect(toggle.getAttribute('aria-label')).toBe('Is spinning')
    toggle.click()
    expect(orb.value.isSpinning).toBe(false)

    const menu = show('shape')
    const select = menu.find<HTMLElement>('select') as $IntentionalAny
    enter(select, 'cube', 'change')
    tick()
    expect(orb.value.shape).toBe('cube')
    expect(menu.find<HTMLElement>('.value').textContent).toBe('Cube')

    show('side').find('input[value=b]').click()
    expect(orb.value.side).toBe('b')

    enter(show('title').find('input'), 'Moon')
    expect(orb.value.title).toBe('Moon')
  })

  test('follows the prop only while it is on the page', async () => {
    const {panel, orb, show} = await setup()
    const {element, find} = show('title')
    element.remove()
    panel.set(orb.props.title, 'Away')
    tick()
    expect(find('input').value).toBe('Orb')
    document.body.append(element)
    expect(find('input').value).toBe('Away')
  })

  test('refuses a prop of another type', async () => {
    const {panel} = await setup()
    const toggle = document.createElement('bs-toggle')
    expect(() => (toggle.field = panel.fields[0])).toThrow(
      `<bs-toggle> can't show "size", a prop of type "number"`,
    )
  })
})

describe('<bs-panel>', () => {
  let warn: jest.SpyInstance
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => warn.mockRestore())

  test('has the props under their headings, and resets them', async () => {
    const {orb, panel} = await setup()
    document.body.innerHTML = '<bs-panel heading="Orb"><p>After</p></bs-panel>'
    const element = document.querySelector('bs-panel')!
    element.controls = panel
    const root = element.shadowRoot!

    const warnings = warn.mock.calls.map(([message]) => message)
    expect(warnings).toEqual([
      expect.stringContaining('no control for "photo"'),
    ])
    const groups = Array.from(root.querySelectorAll('.group'))
    expect(
      groups.map((group) => [
        group.getAttribute('aria-label'),
        group.querySelectorAll('[exportparts]').length,
      ]),
    ).toEqual([
      [null, 8],
      ['Position', 2],
    ])

    const reset = root.querySelector<HTMLElement>('.reset-all')!
    expect(reset.hasAttribute('data-shown')).toBe(false)
    panel.set(orb.props.title, 'Moon')
    tick()
    expect(reset.hasAttribute('data-shown')).toBe(true)
    reset.click()
    expect(orb.value.title).toBe('Orb')

    root.querySelector<HTMLElement>('.heading')!.click()
    expect(element.collapsed).toBe(true)
    expect(root.querySelector<HTMLElement>('.body')!.hidden).toBe(true)
    element.removeAttribute('heading')
    expect(root.querySelector<HTMLElement>('.body')!.hidden).toBe(false)
  })

  test('takes properties that were set before it was defined', async () => {
    const {panel} = await setup()
    const element = document.createElement('bs-panel')
    // As a framework does, before the script that defines the element is in.
    Object.defineProperty(element, 'controls', {
      value: panel,
      configurable: true,
      writable: true,
    })
    document.body.append(element)
    expect(element.shadowRoot!.querySelector('bs-number')).not.toBeNull()
  })

  test('takes a theme, a Studio one too', () => {
    const element = document.createElement('bs-panel')
    element.theme = {
      accent: '#5b6cff',
      radius: 0,
      uiFont: 'Inter',
      dark: {panel: '#101'},
      light: {panel: '#fff'},
    }
    const get = (name: string) =>
      element.style.getPropertyValue(`--controls-${name}`)
    expect(get('accent')).toBe('#5b6cff')
    expect(get('panel')).toBe('light-dark(#fff, #101)')
    expect(get('radius')).toBe('0px')
    expect(get('font')).toBe('"Inter", sans-serif')

    element.theme = {}
    expect(get('accent') + get('panel') + get('radius')).toBe('')
  })
})

test('colours survive the way to hue, saturation and value', () => {
  const none = {h: 0, s: 0, v: 0}
  for (const [r, g, b] of [
    [1, 0, 0],
    [0.2, 0.7, 0.4],
    [0.9, 0.1, 0.8],
    [0.3, 0.3, 0.3],
    [0, 0, 0],
  ]) {
    const back = hsvToRgb(rgbToHsv({r, g, b, a: 1}, none))
    expect(back.r).toBeCloseTo(r)
    expect(back.g).toBeCloseTo(g)
    expect(back.b).toBeCloseTo(b)
  }
})
