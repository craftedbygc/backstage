/*
 * @jest-environment jsdom
 *
 * Editing props of several objects in the controls that Details has for them.
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {types as t} from '@unseenco/backstage/coreExports'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {val} from '@unseenco/backstage/dataverse'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {useVal} from '@unseenco/backstage/react'
import NumberPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/NumberPropEditor'
import RgbaPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/RgbaPropEditor'
import StringPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/StringPropEditor'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import {createCommonProps} from './createCommonProps'
import {findCommonProps} from './findCommonProps'

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    await new Promise((resolve) => setTimeout(resolve, 5))
    getCoreTicker().tick()
  })

const type = (input: HTMLInputElement, value: string) =>
  settle(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', {bubbles: true}))
  })
const press = (input: HTMLInputElement, key: string) =>
  settle(() => {
    input.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true}))
  })

/** One object for each of the configs of its only prop, `p`, in one editor. */
async function setup(Editor: React.FC<$IntentionalAny>, configs: unknown[]) {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const {projectPublic, studio} = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {},
  } as $IntentionalAny)
  const sheet = projectPublic.sheet('Scene')
  const objects = configs.map((p, i) =>
    privateAPI(sheet.object(`Box ${i}`, {p} as $IntentionalAny)),
  )
  const pointer = objects[0].propsP as $IntentionalAny
  const {p: propConfig} = findCommonProps(
    objects.map(({template}) => val(template.configPointer)),
  ).props as $IntentionalAny
  const toolsD = createCommonProps(objects).getSimpleTools(
    pointer.p,
    propConfig,
  )

  const Row = () => {
    const editingTools: $IntentionalAny = useVal(toolsD)
    const {value, mixed} = editingTools
    return React.createElement(Editor, {propConfig, editingTools, value, mixed})
  }
  const el = document.createElement('div')
  const popups = document.createElement('div')
  document.body.append(el, popups)
  const root = createRoot(el)
  await settle(() =>
    root.render(
      React.createElement(ProvideStudioPortalContainer, {
        container: popups,
        children: React.createElement(Row),
      }),
    ),
  )
  const input = el.querySelector('input')!
  await settle(() => input.focus())
  return {
    el,
    popups,
    input,
    studio,
    tools: () => toolsD.getValue() as $IntentionalAny,
    values: () =>
      objects.map(
        (obj) =>
          JSON.parse(
            JSON.stringify(
              obj.getValueByPointer((obj.propsP as $IntentionalAny).p),
            ),
          ) as $IntentionalAny,
      ),
    stop: async () => {
      await settle(() => root.unmount())
      el.remove()
      popups.remove()
    },
  }
}

describe('editors of mixed values', () => {
  beforeAll(() => {
    // jsdom has none, and the picker's popover needs it
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })

  const red = t.rgba({r: 1, g: 0, b: 0, a: 1})
  const blue = t.rgba({r: 0, g: 0, b: 1, a: 0.25})

  test('a hex without alpha leaves the alpha of each', async () => {
    const {input, values, studio, stop} = await setup(RgbaPropEditor, [
      red,
      blue,
    ])
    await type(input, '#00ff00')
    await press(input, 'Enter')
    expect(values()).toEqual([
      {r: 0, g: 1, b: 0, a: 1},
      {r: 0, g: 1, b: 0, a: 0.25},
    ])
    await settle(() => studio.undo())
    expect(values().map(({b}) => b)).toEqual([0, 1])

    await settle(() => input.focus())
    await type(input, '#00ff0080')
    await press(input, 'Enter')
    expect(values()[0]).toEqual(values()[1])
    await stop()
  })

  test('so does the picker, unless its alpha is changed', async () => {
    const {el, popups, values, stop} = await setup(RgbaPropEditor, [red, blue])
    await settle(() =>
      el.querySelector<HTMLElement>('[aria-label="Pick colour"]')!.click(),
    )
    await settle()
    const [hex, alpha] = popups.querySelectorAll('input') as $IntentionalAny
    await settle(() => hex.focus())
    await type(hex, '#00ff00')
    await press(hex, 'Enter')
    expect(values().map(({g, a}) => [g, a])).toEqual([
      [1, 1],
      [1, 0.25],
    ])

    await settle(() => alpha.focus())
    await type(alpha, '5')
    await type(alpha, '50')
    await press(alpha, 'Enter')
    expect(values().map(({a}) => a)).toEqual([0.5, 0.5])
    await stop()
  })

  test('the picker opens right after the page has loaded', async () => {
    const now = jest.spyOn(performance, 'now').mockReturnValue(50)
    const {el, popups, stop} = await setup(RgbaPropEditor, [red, blue])
    await settle(() =>
      el.querySelector<HTMLElement>('[aria-label="Pick colour"]')!.click(),
    )
    now.mockRestore()
    await settle()
    expect(popups.querySelectorAll('input')).toHaveLength(2)
    await stop()
  })

  test('text can be emptied for all', async () => {
    const {input, values, stop} = await setup(StringPropEditor, ['one', 'two'])
    // Only looking changes nothing
    await press(input, 'Enter')
    expect(values()).toEqual(['one', 'two'])

    await settle(() => input.focus())
    await type(input, 'a')
    await type(input, '')
    await press(input, 'Enter')
    expect(values()).toEqual(['', ''])
    await stop()
  })

  test('each number is rounded to its own precision', async () => {
    const {input, tools, values, stop} = await setup(NumberPropEditor, [
      t.number(1, {precision: 0}),
      t.number(1.25, {precision: 2}),
      t.number(Math.PI / 4, {precision: 1, display: 'degrees'}),
    ])
    await settle(() => tools().permanentlyChangeEach((v: number) => v + 1))
    expect(values()[0]).toBe(2)
    expect(values()[1]).toBe(2.25)
    // 102.3 degrees
    expect(values()[2]).toBe(1.785472)

    await type(input, '4.56')
    await press(input, 'Enter')
    expect(values().slice(0, 2)).toEqual([5, 4.56])
    await stop()
  })
})
