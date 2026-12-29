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
import {definePropEditor} from './propEditorDefinition'
import type {
  PropEditorContext,
  PropEditorDefinition,
} from './propEditorDefinition'

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    await new Promise((resolve) => setTimeout(resolve, 5))
    getCoreTicker().tick()
  })

const dial = (value: number) =>
  t.custom('acme/dial', {
    extends: t.number(value),
    editorOptions: {ticks: 4},
  })
const pair = () =>
  t.custom('acme/pair', {
    default: [1, 2],
    sanitize: (json) => (Array.isArray(json) ? json : undefined),
  })

const cleanups: Array<() => void | Promise<void>> = []
afterEach(async () => {
  for (const clean of cleanups.splice(0).reverse()) await clean()
})

/** One object per config of its only prop, `p`, shown in one row. */
async function setup(configs: $IntentionalAny[]) {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const {sheet, studio} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const publicObjects = configs.map((p, i) =>
    sheet.publicApi.object(`Box ${i}`, {p}),
  )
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
    return React.createElement(
      'div',
      {'data-layout': editor.layout},
      editor.render({propConfig: conf, editingTools, value, mixed}),
    )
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
  let mounted = true
  const unmount = async () => {
    if (!mounted) return
    mounted = false
    await settle(() => root.unmount())
    el.remove()
  }
  cleanups.push(unmount)
  return {
    el,
    studio,
    unmount,
    values: () => publicObjects.map((obj) => (obj.value as $IntentionalAny).p),
    extend: async (propEditors: PropEditorDefinition[], id = 'acme') => {
      let remove = () => {}
      await settle(() => {
        remove = studio.publicApi.extend({id, propEditors}) as () => void
      })
      cleanups.push(() => settle(remove))
      return () => settle(remove)
    },
  }
}

/** An editor that keeps what `mount` was given. */
function spyEditor(type = 'acme/dial', layout?: 'row' | 'block') {
  const seen = {
    context: null as null | PropEditorContext,
    changes: [] as unknown[],
    cleaned: 0,
  }
  const definition = definePropEditor({
    type,
    layout,
    mount(context) {
      seen.context = context
      context.node.textContent = 'mine'
      context.prop.onChange((now) => seen.changes.push(now), {
        signal: context.signal,
      })
      return () => {
        seen.cleaned++
      }
    },
  })
  return {definition, seen}
}

describe('the editor of a custom type', () => {
  test('replaces the control once it is registered, and gives it back', async () => {
    const {el, extend} = await setup([dial(1)])
    expect(el.querySelector('input')).not.toBe(null)
    const {definition, seen} = spyEditor('acme/dial', 'block')
    const remove = await extend([definition])
    expect(el.querySelector('input')).toBe(null)
    expect(el.textContent).toBe('mine')
    expect(el.querySelector('[data-layout="block"]')).not.toBe(null)
    expect(seen.context!.options).toEqual({ticks: 4})
    expect(seen.context!.prop.label).toBe('P')
    await remove()
    expect(el.querySelector('input')).not.toBe(null)
    expect(seen.cleaned).toBe(1)
    expect(seen.context!.signal.aborted).toBe(true)
  })

  test('scrub, set, discard and undo', async () => {
    const {studio, extend, values, unmount} = await setup([dial(1)])
    const {definition, seen} = spyEditor()
    await extend([definition])
    const {prop} = seen.context!

    await settle(() => prop.scrub(5))
    expect(values()).toEqual([5])
    await settle(() => prop.discard())
    expect(values()).toEqual([1])

    await settle(() => prop.scrub(6))
    await settle(() => prop.scrub(7))
    await settle(() => prop.set(8))
    expect(prop.value).toBe(8)
    await settle(() => prop.discard()) // nothing to discard
    expect(values()).toEqual([8])
    await settle(() => studio.undo())
    expect(values()).toEqual([1])
    expect(seen.changes).toEqual(
      [1, 5, 1, 6, 7, 8, 1].map((value) => ({value, mixed: false})),
    )

    // A control that goes away mid-drag leaves nothing behind
    await settle(() => prop.scrub(9))
    await unmount()
    await settle()
    expect(values()).toEqual([1])
  })

  test('sets all selected objects', async () => {
    const {extend, values} = await setup([dial(1), dial(2)])
    const {definition, seen} = spyEditor()
    await extend([definition])
    expect(seen.changes).toEqual([{value: 1, mixed: true}])
    await settle(() => seen.context!.prop.set(3))
    expect(values()).toEqual([3, 3])
    expect(seen.context!.prop.mixed).toBe(false)
  })

  test('one that throws leaves the control of the type', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    cleanups.push(() => error.mockRestore())
    const {el, extend} = await setup([dial(1)])
    await extend([
      definePropEditor({
        type: 'acme/dial',
        mount: () => Promise.reject(new Error('nope')),
      }),
    ])
    expect(el.querySelector('input')).not.toBe(null)
    expect(error.mock.calls[0][0]).toMatch(/"acme\/dial" failed/)
  })

  test('a new kind of value without one shows as text', async () => {
    const {el, extend} = await setup([pair()])
    expect(el.textContent).toBe('[1,2]')
    const {definition} = spyEditor('acme/pair')
    await extend([definition])
    expect(el.textContent).toBe('mine')
  })
})

test('extend() refuses editors it cannot use', async () => {
  const {studio, extend} = await setup([dial(1)])
  const {definition} = spyEditor()
  await extend([definition])
  const add =
    (id: string, ...propEditors: $IntentionalAny[]) =>
    () => {
      studio.publicApi.extend({id, propEditors})
    }
  expect(add('other', definition)).toThrow(/supplied by extension "acme"/)
  const twice = {...definition, type: 'acme/twice'}
  expect(add('other', twice, twice)).toThrow(/already exists/)
  expect(add('other', {type: 'acme/x'})).toThrow(/needs a mount/)
  expect(add('other', {...twice, layout: 'tall'})).toThrow(/'row' or 'block'/)
  expect(add('other', {...twice, type: 'a'})).toThrow(/3 or more characters/)
})
