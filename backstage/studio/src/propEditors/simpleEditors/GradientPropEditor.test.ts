/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {types as t} from '@unseenco/backstage/coreExports'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {useVal} from '@unseenco/backstage/react'
import {createCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/createCommonProps'
import {findCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/findCommonProps'
import {useSimplePropEditor} from '@unseenco/backstage/studio/propEditors/simpleEditors/useSimplePropEditor'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {val} from '@unseenco/backstage/dataverse'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    await new Promise((resolve) => setTimeout(resolve, 5))
    getCoreTicker().tick()
  })

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const clean of cleanups.splice(0).reverse()) await clean()
})

const BAR_WIDTH = 200

// jsdom has no layout, and no window to focus
window.focus = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** The open editor for the gradients of one object each, `'#f00 0, #00f 1'`. */
async function setup(...gradients: string[]) {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const {sheet, studio} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const publicObjects = gradients.map((text, i) => {
    const stops = text.split(', ').map((stop) => {
      const [color, at] = stop.split(' ')
      return {color, at: Number(at)}
    })
    return sheet.publicApi.object(`Box ${i}`, {p: t.gradient(stops)})
  })
  const objects = publicObjects.map((obj) => privateAPI(obj))
  const {p: conf} = findCommonProps(
    objects.map(({template}) => val(template.configPointer)),
  ).props as $IntentionalAny
  const toolsD = createCommonProps(objects).getSimpleTools(
    (objects[0].propsP as $IntentionalAny).p,
    conf,
  )
  const Row = () => {
    const editingTools: $IntentionalAny = useVal(toolsD)
    const {value, mixed} = editingTools
    const editor = useSimplePropEditor(conf, 'P')
    return editor.render({propConfig: conf, editingTools, value, mixed})
  }
  const el = document.createElement('div')
  document.body.append(el)
  const root = createRoot(el)
  await settle(() =>
    root.render(
      React.createElement(ProvideStudioPortalContainer, {
        container: el,
        children: React.createElement(Row),
      }),
    ),
  )
  cleanups.push(async () => {
    await settle(() => root.unmount())
    el.remove()
  })
  const opener = el.querySelector<HTMLElement>('[aria-expanded]')!
  await settle(() => opener.click())

  const handles = () =>
    Array.from(el.querySelectorAll<HTMLElement>('[aria-label^="Colour "]'))
  const bar = handles()[0].parentElement!
  Object.defineProperty(bar, 'offsetWidth', {value: BAR_WIDTH})
  bar.getBoundingClientRect = () =>
    ({left: 0, top: 0, width: BAR_WIDTH, height: 24}) as DOMRect

  const pointer = (type: string, target: EventTarget, at: number) =>
    settle(() => {
      const x = at * BAR_WIDTH
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        screenX: x,
      })
      Object.assign(event, {
        pointerId: 1,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
      })
      target.dispatchEvent(event)
    })
  return {
    el,
    bar,
    opener,
    handles,
    studio,
    pointer,
    undo: () => settle(() => studio.undo()),
    press: (key: string, options = {}) =>
      settle(() => {
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', {key, bubbles: true, ...options}),
        )
      }),
    release: () =>
      settle(() => {
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keyup', {bubbles: true}),
        )
      }),
    click: (label: string) =>
      settle(() =>
        el.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click(),
      ),
    /** The colours and places of each object's gradient. */
    values: () => publicObjects.map((obj) => `${obj.value.p}`),
    selected: () => handles().findIndex((one) => 'selected' in one.dataset),
  }
}

const redToBlue = '#f00 0, #00f 1'

test('dragging a stop past another is one undo step', async () => {
  const {handles, pointer, values, undo, selected} = await setup(
    '#f00 0, #0f0 0.5, #00f 1',
  )
  await pointer('pointerdown', handles()[0], 0)
  await pointer('pointermove', document, 0.25)
  expect(values()).toEqual(['#ff0000 25%, #00ff00 50%, #0000ff 100%'])
  await pointer('pointermove', document, 0.75)
  expect(values()).toEqual(['#00ff00 50%, #ff0000 75%, #0000ff 100%'])
  expect(selected()).toBe(1)
  expect(document.activeElement).toBe(handles()[1])
  await pointer('pointerup', document, 0.75)
  expect(values()).toEqual(['#00ff00 50%, #ff0000 75%, #0000ff 100%'])
  await undo()
  expect(values()).toEqual(['#ff0000 0%, #00ff00 50%, #0000ff 100%'])
})

test('a cancelled drag leaves nothing behind', async () => {
  const {handles, pointer, values} = await setup(redToBlue)
  await pointer('pointerdown', handles()[1], 1)
  await pointer('pointermove', document, 0.5)
  expect(values()).toEqual(['#ff0000 0%, #0000ff 50%'])
  await pointer('pointercancel', document, 0.5)
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
})

test('pressing the bar adds a stop, which moves until it is let go', async () => {
  const {bar, pointer, values, undo, selected, handles} = await setup(redToBlue)
  await pointer('pointerdown', bar, 0.5)
  expect(values()).toEqual(['#ff0000 0%, #7f007f 50%, #0000ff 100%'])
  await pointer('pointermove', document, 0.25)
  await pointer('pointerup', document, 0.25)
  expect(values()).toEqual(['#ff0000 0%, #7f007f 25%, #0000ff 100%'])
  expect(selected()).toBe(1)
  expect(document.activeElement).toBe(handles()[1])
  await undo()
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
  expect(handles()).toHaveLength(2)

  // Without moving it, too
  await pointer('pointerdown', bar, 0.5)
  await pointer('pointerup', document, 0.5)
  expect(values()).toEqual(['#ff0000 0%, #7f007f 50%, #0000ff 100%'])
})

test('keys move and remove the stop, and holding one is one undo step', async () => {
  const {handles, press, release, values, undo} = await setup(
    '#f00 0, #0f0 0.5, #00f 1',
  )
  const outside = jest.fn()
  window.addEventListener('keydown', outside)
  await settle(() => handles()[1].focus())
  for (let i = 0; i < 3; i++) await press('ArrowRight')
  await press('ArrowRight', {shiftKey: true})
  await release()
  expect(values()).toEqual(['#ff0000 0%, #00ff00 63%, #0000ff 100%'])
  await undo()
  expect(values()).toEqual(['#ff0000 0%, #00ff00 50%, #0000ff 100%'])

  await press('Home')
  await release()
  await press('End')
  await release()
  expect(values()).toEqual(['#ff0000 0%, #00ff00 100%, #0000ff 100%'])
  await press('Delete')
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
  // Two is the least
  await press('Delete')
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
  // Studio's own shortcuts have the same keys
  expect(outside).not.toHaveBeenCalled()
  window.removeEventListener('keydown', outside)
})

test('the buttons add and remove', async () => {
  const {click, values, selected} = await setup(redToBlue)
  await click('Add a colour')
  expect(values()).toEqual(['#ff0000 0%, #7f007f 50%, #0000ff 100%'])
  expect(selected()).toBe(1)
  await click('Remove this colour')
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
})

test('typing a colour and then pressing another stop sets it on the first', async () => {
  const {el, handles, pointer, values, selected} = await setup(redToBlue)
  const hex = Array.from(el.querySelectorAll('input')).find(
    ({value}) => value === '#ff0000',
  )!
  await settle(() => hex.focus())
  await settle(() => {
    const {set} = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!
    set!.call(hex, '#00ff00')
    hex.dispatchEvent(new Event('input', {bubbles: true}))
  })
  await pointer('pointerdown', handles()[1], 1)
  await pointer('pointermove', document, 0.5)
  await pointer('pointerup', document, 0.5)
  expect(values()).toEqual(['#00ff00 0%, #0000ff 50%'])
  expect(selected()).toBe(1)
})

test('several objects: shows that they differ, and an edit sets all', async () => {
  const {opener, press, release, handles, values, undo} = await setup(
    redToBlue,
    '#fff 0, #000 1',
  )
  expect('mixed' in opener.dataset).toBe(true)
  await settle(() => handles()[1].focus())
  await press('ArrowLeft')
  await release()
  expect(values()).toEqual(Array(2).fill('#ff0000 0%, #0000ff 99%'))
  expect('mixed' in opener.dataset).toBe(false)
  await undo()
  expect(values()).toEqual([
    '#ff0000 0%, #0000ff 100%',
    '#ffffff 0%, #000000 100%',
  ])
})

test('closing it in the middle of an edit leaves nothing behind', async () => {
  const {handles, pointer, values, opener} = await setup(redToBlue)
  await pointer('pointerdown', handles()[1], 1)
  await pointer('pointermove', document, 0.5)
  await settle(() => opener.click())
  await settle()
  expect(values()).toEqual(['#ff0000 0%, #0000ff 100%'])
})
