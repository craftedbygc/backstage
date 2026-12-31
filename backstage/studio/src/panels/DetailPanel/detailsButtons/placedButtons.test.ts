/*
 * @jest-environment jsdom
 *
 * Details buttons next to a prop: `before` and `after`.
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {types as t} from '@unseenco/backstage/coreExports'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {IStudio} from '@unseenco/backstage/studio/BackstageStudio'
import ObjectDetails from '@unseenco/backstage/studio/panels/DetailPanel/ObjectDetails'
import SelectionDetails from '@unseenco/backstage/studio/panels/DetailPanel/SelectionDetails'
import SheetDetails from '@unseenco/backstage/studio/panels/DetailPanel/SheetDetails'
import {clearDetailFilter} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const config = () => ({
  size: 1,
  opacity: 1,
  position: {x: 0, y: 0, z: 0},
  material: t.compound(
    {shine: 0.5, surface: {roughness: 1}, wireframe: false},
    {groups: [{label: 'Debugging', props: ['wireframe']}]},
  ),
})

let studio: IStudio
let sheet: ISheet
let object: ISheetObject<ReturnType<typeof config>>
let tick: () => Promise<void>
let el: HTMLElement
let root: Root
const removers: Array<() => void> = []
const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
const noop = () => {}

beforeEach(async () => {
  const setup = await setupTestSheet({staticOverrides: {byObject: {}}})
  studio = setup.studio.publicApi
  sheet = setup.sheet.publicApi
  object = sheet.object('box', config())
  tick = () => act(async () => setup.ticker.tick())
  el = document.createElement('div')
  document.body.appendChild(el)
  root = createRoot(el)
})

afterEach(() => {
  act(() => root.unmount())
  el.remove()
  removers.splice(0).forEach((remove) => remove())
  clearDetailFilter()
  warn.mockClear()
})

const add = ((...args: Parameters<IStudio['addDetailsButtons']>) => {
  let remove!: () => void
  act(() => {
    remove = studio.addDetailsButtons(...args)
  })
  removers.push(remove)
  return () => act(remove)
}) as IStudio['addDetailsButtons']

const render = async (element: React.ReactElement) => {
  act(() => root.render(element))
  await tick()
}
const show = (shown: ISheetObject<any> = object) =>
  render(React.createElement(ObjectDetails, {obj: privateAPI(shown)}))

/** Buttons as `[label]` or, in the bar, `{label}`; prop names between them. */
const rows = () =>
  Array.from(
    el.querySelectorAll(
      '[data-testid="DetailPanel-PlacedButtons"], [data-testid="DetailPanel-Buttons"], [data-prop-row], [data-prop-group], [data-testid="DetailPanel-Section"]',
    ),
  )
    .map((row) => {
      const labels = Array.from(row.querySelectorAll('button'), (b) =>
        b.textContent!.trim(),
      ).join(' ')
      const testId = row.getAttribute('data-testid')
      if (testId === 'DetailPanel-Section') return '#'
      if (testId === 'DetailPanel-Buttons') return `{${labels}}`
      if (testId) return `[${labels}]`
      return /size|opacity|position|material|shine|surface|roughness|Debugging|wireframe|mood|^[xyz]/.exec(
        row.textContent!,
      )?.[0]
    })
    // Without the head, which has a row's mark but no prop.
    .filter(Boolean)
const buttons = () => rows().filter((row) => row && /^[[{#]/.test(row))
const click = async (selector: string) => {
  await act(async () => el.querySelector<HTMLElement>(selector)!.click())
  await tick()
}
const toggle = (label: string) => click(`[aria-label="${label}"]`)
const filter = async (value: string) => {
  const input = el.querySelector('input')!
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', {bubbles: true}))
  })
  await tick()
}

test('goes above or below a prop, nested ones and compounds included', async () => {
  const {props} = object
  add(object, [
    {label: 'top', before: props, onClick: noop},
    {label: 'a', after: props.size, onClick: noop},
    {label: 'b', after: props.size, onClick: noop},
    {label: 'c', before: props.material, onClick: noop},
    {label: 'd', after: props.material.surface.roughness, onClick: noop},
    {label: 'e', before: props.material.wireframe, onClick: noop},
    {label: 'f', after: props.material, onClick: noop},
    {label: 'end', after: props, onClick: noop},
    {label: 'bar', onClick: noop},
  ])
  await show()
  expect(rows()).toEqual([
    '[top]',
    'size',
    '[a b]',
    'opacity',
    'position',
    '[c]',
    'material',
    'shine',
    'surface',
    'roughness',
    '[d]',
    'Debugging',
    '[e]',
    'wireframe',
    '[f]',
    '[end]',
    '{bar}',
  ])
  expect(warn).not.toHaveBeenCalled()
})

test('hides with its prop in a collapsed compound', async () => {
  const {material} = object.props
  add(object, [
    {label: 'in', after: material.surface.roughness, onClick: noop},
    {label: 'grouped', after: material.wireframe, onClick: noop},
    {label: 'out', after: material, onClick: noop},
  ])
  await show()
  expect(buttons()).toEqual(['[in]', '[grouped]', '[out]'])
  await toggle('Collapse Debugging')
  expect(buttons()).toEqual(['[in]', '[out]'])
  await toggle('Collapse material')
  expect(buttons()).toEqual(['[out]'])
})

test("goes around a vector's row while its parts are on one row", async () => {
  const {position} = object.props
  add(object, [
    {label: 'y', after: position.y, onClick: noop},
    {label: 'x', before: position.x, onClick: noop},
    {label: 'all', after: position, onClick: noop},
  ])
  await show()
  expect(rows().slice(2, 6)).toEqual(['[x]', 'position', '[y]', '[all]'])
  await toggle('Expand position')
  expect(rows().slice(2, 9)).toEqual([
    'position',
    '[x]',
    'x',
    'y',
    '[y]',
    'z',
    '[all]',
  ])
})

test('shows with the filter when its prop does', async () => {
  const {props} = object
  add(object, [
    {label: 'a', after: props.size, onClick: noop},
    {label: 'b', after: props.material.shine, onClick: noop},
    {label: 'bar', onClick: noop},
  ])
  await show()
  await filter('shine')
  expect(rows()).toEqual(['material', 'shine', '[b]', '{bar}'])
  await filter('nothing')
  expect(buttons()).toEqual(['{bar}'])
  expect(el.textContent).toContain('No matching properties')
})

test('goes to the bar, with one warning, when the object has no such prop', async () => {
  const other = sheet.object('other', {size: 1})
  add(object, [
    {label: 'gone', after: (object.props as any).gone.x, onClick: noop},
    {label: 'other', after: other.props.size, onClick: noop},
  ])
  await show()
  expect(buttons()).toEqual(['{gone other}'])
  await show(other)
  await show()
  expect(warn).toHaveBeenCalledTimes(2)
  expect(warn.mock.calls[0][0]).toContain('“gone”')
  expect(warn.mock.calls[0][0]).toContain('(gone.x)')
})

test('moves next to a prop that is added later', async () => {
  add(object, [{label: 'A', after: (object.props as any).later, onClick: noop}])
  await show()
  expect(buttons()).toEqual(['{A}'])
  act(() => {
    sheet.object('box', {...config(), later: 1}, {reconfigure: true})
  })
  await tick()
  expect(buttons()).toEqual(['[A]'])
})

test('follows adding, removing and replacing while the pane is open', async () => {
  const {props} = object
  await show()
  expect(buttons()).toEqual([])
  add(object, [{label: 'A', after: props.size, onClick: noop}])
  await tick()
  expect(rows().slice(0, 2)).toEqual(['size', '[A]'])
  const remove = add(object, [
    {label: 'A', before: props.opacity, onClick: noop},
  ])
  const removeB = add(object, [{label: 'B', after: props.size, onClick: noop}])
  await tick()
  expect(rows().slice(0, 4)).toEqual(['size', '[B]', '[A]', 'opacity'])
  removeB()
  remove()
  await tick()
  expect(rows().slice(0, 3)).toEqual(['size', '[A]', 'opacity'])
})

test('a function runs once for all places, and again when a value changes', async () => {
  const build = jest.fn(({object}: {object: ISheetObject<any>}) => [
    {
      label: `size ${object.value.size}`,
      after: object.props.size,
      onClick: () => studio.transaction(({set}) => set(object.props.size, 2)),
    },
    {label: 'other', before: object.props.material.shine, onClick: noop},
  ])
  add(() => true, build)
  await show()
  expect(buttons()).toEqual(['[size 1]', '[other]'])
  expect(build).toHaveBeenCalledTimes(1)
  await click('[data-testid="DetailPanel-PlacedButtons"] button')
  expect(object.value.size).toBe(2)
  expect(buttons()).toEqual(['[size 2]', '[other]'])
})

test('with several objects selected, shows in their sections, not in Shared props', async () => {
  const second = sheet.object('second', config())
  const seen: unknown[] = []
  add(
    () => true,
    ({object}) => [
      {
        label: 'A',
        after: object.props.size,
        onClick: (c) => seen.push(c.object),
      },
    ],
  )
  await render(
    React.createElement(SelectionDetails, {
      objects: [privateAPI(object), privateAPI(second)],
    }),
  )
  expect(el.textContent).toContain('Shared props')
  expect(buttons()).toEqual(['#', '#', '[A]', '#', '[A]'])
  const placed = el.querySelectorAll<HTMLElement>(
    '[data-testid="DetailPanel-PlacedButtons"] button',
  )
  await act(async () => placed.forEach((button) => button.click()))
  expect(seen).toEqual([object, second])
})

test("a sheet's own buttons go next to its props", async () => {
  const props = sheet.props({mood: 1})
  add(sheet, [
    {label: 'A', after: props.props.mood, onClick: noop},
    {label: 'bar', onClick: noop},
  ])
  await render(
    React.createElement(SheetDetails, {sheetPropsObject: privateAPI(props)}),
  )
  expect(rows()).toEqual(['mood', '[A]', '{bar}'])
})

test('rejects two places, or something that is not a prop', () => {
  const any = studio as any
  const {size} = object.props
  expect(() =>
    any.addDetailsButtons(object, [
      {label: 'A', before: size, after: size, onClick: noop},
    ]),
  ).toThrow(/both/)
  expect(() =>
    any.addDetailsButtons(object, [{label: 'A', after: 'size', onClick: noop}]),
  ).toThrow(/object\.props\.position/)
})

test('places are typed by the props of the object', () => {
  ;() =>
    studio.addDetailsButtons(object, ({object}) => [
      {label: 'A', after: object.props.material.shine, onClick: noop},
      // @ts-expect-error no such prop
      {label: 'B', after: object.props.nope, onClick: noop},
    ])
  ;() =>
    // @ts-expect-error a name isn't a prop
    studio.addDetailsButtons(object, [
      {label: 'C', after: 'size', onClick: noop},
    ])
})
