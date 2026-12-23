/*
 * @jest-environment jsdom
 *
 * Clicking a prop in the sequencer: what opens in Details, and when it scrolls.
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {types as t} from '@unseenco/backstage/coreExports'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {outlineSelectedSheetObjects} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import ObjectDetails from './ObjectDetails'
import SelectionDetails from './SelectionDetails'
import styles from './DetailPanel.module.css'
import {showPropInDetails} from './showPropInDetails'
import PrimitivePropRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Left/PrimitivePropRow'

const config = () => ({
  visible: true,
  position: {x: 0, y: 0, z: 0},
  material: t.compound(
    {
      color: 'red',
      surface: {roughness: 0.5, offset: {x: 0, y: 0}},
      wireframe: false,
    },
    {groups: [{label: 'Debugging', props: ['wireframe'], collapsed: true}]},
  ),
})

const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const testFull = isLite ? test.skip : test

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    // The scroll waits for a frame
    await new Promise((resolve) => setTimeout(resolve, 60))
    getCoreTicker().tick()
  })

/** Every row is `height` tall and starts at `top` of a 400px pane. */
let rowTop = 0
const rect = (top: number, height: number) =>
  ({top, height, bottom: top + height}) as DOMRect

async function setup(count: number) {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const {projectPublic, studio} = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {},
  } as $IntentionalAny)
  const sheet = projectPublic.sheet('Scene')
  const objects = Array.from({length: count}, (_, i) =>
    privateAPI(sheet.object(`Box ${i + 1}`, config())),
  )
  const select = (selected: SheetObject[]) =>
    studio.transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.outline.selection.set(selected)
    })

  const pane = document.createElement('div')
  pane.className = styles.body
  document.body.append(pane)
  const root = createRoot(pane)
  const render = (selected: SheetObject[]) =>
    settle(() => {
      select(selected)
      root.render(
        selected.length > 1
          ? React.createElement(SelectionDetails, {objects: selected})
          : React.createElement(ObjectDetails, {obj: selected[0]}),
      )
    })
  jest
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      return this === pane
        ? rect(0, 400)
        : this.hasAttribute('data-prop-row')
          ? rect(rowTop, 20)
          : rect(0, 40)
    })
  const text = () => pane.textContent ?? ''
  const filter = () => pane.querySelector('input')!
  const type = (value: string) =>
    settle(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(filter(), value)
      filter().dispatchEvent(new Event('input', {bubbles: true}))
    })
  const toggle = (label: string) =>
    settle(() =>
      pane.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click(),
    )
  const openSections = () =>
    Array.from(
      pane.querySelectorAll('section > div > button'),
      (el) => el.getAttribute('aria-expanded') === 'true',
    )
  const stop = async () => {
    await settle(() => root.unmount())
    pane.remove()
  }
  return {
    studio,
    objects,
    render,
    pane,
    text,
    filter,
    type,
    toggle,
    openSections,
    stop,
  }
}

beforeEach(() => {
  rowTop = 100
})
afterEach(() => jest.restoreAllMocks())

test('opens every folder and group on the way, and leaves the others', async () => {
  const {objects, render, text, toggle, stop} = await setup(1)
  await render(objects)
  await toggle('Collapse surface')
  await toggle('Collapse material')
  expect(text()).not.toContain('roughness')

  await settle(() =>
    showPropInDetails(objects[0], ['material', 'surface', 'roughness']),
  )
  expect(text()).toContain('roughness')
  expect(text()).not.toContain('wireframe')

  await toggle('Collapse material')
  await settle(() => showPropInDetails(objects[0], ['material', 'wireframe']))
  expect(text()).toContain('wireframe')
  await stop()
})

test('leaves a vector on one row, where its fields already are', async () => {
  const {objects, render, pane, toggle, stop} = await setup(1)
  await render(objects)
  await toggle('Collapse material')
  await settle(() =>
    showPropInDetails(objects[0], ['material', 'surface', 'offset', 'x']),
  )
  expect(pane.querySelector('[aria-label="Expand offset"]')).toBeTruthy()
  await stop()
})

test('scrolls only to a row that is out of view', async () => {
  const {objects, render, pane, stop} = await setup(1)
  await render(objects)
  await settle(() => showPropInDetails(objects[0], ['material', 'color']))
  expect(pane.scrollTop).toBe(0)

  rowTop = 900
  await settle(() => showPropInDetails(objects[0], ['material', 'color']))
  // To the middle of what the filter leaves free: 40 to 400
  expect(pane.scrollTop).toBe(910 - 220)

  // Under the filter
  pane.scrollTop = 500
  rowTop = 30
  await settle(() => showPropInDetails(objects[0], ['material', 'color']))
  expect(pane.scrollTop).toBe(500 + 40 - 220)
  await stop()
})

test('clears a filter only when it hides the prop', async () => {
  const {objects, render, type, filter, text, stop} = await setup(1)
  await render(objects)
  await type('rough')
  await settle(() =>
    showPropInDetails(objects[0], ['material', 'surface', 'roughness']),
  )
  expect(filter().value).toBe('rough')
  await type('material')
  await settle(() => showPropInDetails(objects[0], ['material', 'color']))
  expect(filter().value).toBe('material')

  await type('rough')
  await settle(() => showPropInDetails(objects[0], ['visible']))
  expect(filter().value).toBe('')
  expect(text()).toContain('visible')
  await stop()
})

test("opens the object's section and keeps the selection", async () => {
  const {objects, render, openSections, stop} = await setup(5)
  const selected = objects.slice(0, 4)
  await render(selected)
  // "Shared props" comes first
  expect(openSections()).toEqual([true, true, true, true, false])
  await settle(() => showPropInDetails(objects[3], ['visible']))
  expect(openSections()).toEqual([true, true, true, true, true])
  expect(outlineSelectedSheetObjects()).toEqual(selected)

  await settle(() => showPropInDetails(objects[4], ['visible']))
  expect(outlineSelectedSheetObjects()).toEqual([objects[4]])
  await stop()
})

testFull(
  'the keyframe buttons of a prop leave a selection with its object',
  async () => {
    const {objects, render, studio, stop} = await setup(3)
    const [a, b, c] = objects
    await render([a, b])
    const el = document.createElement('div')
    document.body.append(el)
    const root = createRoot(el)
    const pressMark = async (sheetObject: SheetObject) => {
      studio.transaction(({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
          {
            ...sheetObject.address,
            pathToProp: ['visible'],
            sequenceVariant: 'default' as $IntentionalAny,
          },
          t.boolean(true),
        )
      })
      await settle(() =>
        root.render(
          React.createElement(PrimitivePropRow, {
            key: sheetObject.address.objectKey,
            leaf: {
              type: 'primitiveProp',
              sheetObject,
              pathToProp: ['visible'],
              propConf: t.boolean(true),
              depth: 1,
              nodeHeight: 20,
              shouldRender: true,
            } as $IntentionalAny,
          }),
        ),
      )
      await settle(() =>
        el.querySelector<HTMLElement>('button[data-prop-mark]')!.click(),
      )
    }

    await pressMark(b)
    expect(outlineSelectedSheetObjects()).toEqual([a, b])
    await pressMark(c)
    expect(outlineSelectedSheetObjects()).toEqual([c])
    await settle(() => root.unmount())
    el.remove()
    await stop()
  },
)
