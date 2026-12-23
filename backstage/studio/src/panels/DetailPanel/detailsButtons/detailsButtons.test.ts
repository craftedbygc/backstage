/*
 * @jest-environment jsdom
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {IStudio} from '@unseenco/backstage/studio/BackstageStudio'
import * as globalVariableNames from '@unseenco/backstage-shared/globalVariableNames'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import DetailsButtons from './DetailsButtons'
import {sheetHasDetailsButtons} from './detailsButtonsRegistry'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
// jsdom has none; ScrollArea needs one.
;(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const sheetState: SheetState_Historic = {
  staticOverrides: {byObject: {}},
}

let studio: IStudio
let sheet: ISheet
let object: ISheetObject<{x: number; y: number}>
let tick: () => Promise<void>
let undo: () => void
let el: HTMLElement
let root: Root
const removers: Array<() => void> = []
const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})

beforeEach(async () => {
  const setup = await setupTestSheet(sheetState)
  studio = setup.studio.publicApi
  sheet = setup.sheet.publicApi
  object = sheet.object('box', {x: 1, y: 2})
  // Components follow prisms in a microtask, so this awaits.
  tick = () => act(async () => setup.ticker.tick())
  undo = () => act(() => setup.studio.undo())
  el = document.createElement('div')
  document.body.appendChild(el)
  root = createRoot(el)
})

afterEach(() => {
  act(() => root.unmount())
  el.remove()
  removers.splice(0).forEach((remove) => remove())
  notificationsStore.clear()
  consoleError.mockClear()
})

const add = ((...args: Parameters<IStudio['addDetailsButtons']>) => {
  let remove!: () => void
  act(() => {
    remove = studio.addDetailsButtons(...args)
  })
  removers.push(remove)
  return () => act(remove)
}) as IStudio['addDetailsButtons']

function show(shown: ISheetObject<any> | null = object) {
  act(() =>
    root.render(
      React.createElement(DetailsButtons, {
        sheet: privateAPI(sheet),
        object: shown ? privateAPI(shown) : undefined,
      }),
    ),
  )
}

const buttons = () => Array.from(el.querySelectorAll('button'))
const labels = () => buttons().map((b) => b.textContent)
const click = (label: string) =>
  act(async () =>
    buttons()
      .find((b) => b.textContent === label)!
      .click(),
  )
const isOff = (label: string) =>
  buttons()
    .find((b) => b.textContent === label)!
    .getAttribute('aria-disabled') === 'true'

describe('studio.addDetailsButtons()', () => {
  test('shows on the object, sheet or matched objects it was added to', () => {
    const other = sheet.object('other', {x: 0})
    const noop = () => {}
    add(object, [{label: 'object', onClick: noop}])
    add(sheet, [{label: 'sheet', onClick: noop}])
    add(
      (o) => o.address.objectKey === 'other',
      [{label: 'matched', onClick: noop}],
    )

    show()
    expect(labels()).toEqual(['object'])
    show(other)
    expect(labels()).toEqual(['matched'])
    show(null)
    expect(labels()).toEqual(['sheet'])
  })

  test("a sheet's Details also show the buttons of its props object", () => {
    const props = sheet.props({mood: 1})
    const seen: unknown[] = []
    add(props, [{label: 'props', onClick: (c) => seen.push(c.object)}])
    show(null)
    expect(labels()).toEqual(['props'])
    buttons()[0].click()
    expect(seen).toEqual([props])
  })

  test('renders nothing without buttons, and follows adding and removing', async () => {
    show()
    expect(el.innerHTML).toBe('')
    expect(sheetHasDetailsButtons(privateAPI(sheet))).toBe(false)
    const remove = add(object, [{label: 'A', onClick: () => {}}])
    await tick()
    expect(labels()).toEqual(['A'])
    remove()
    await tick()
    expect(el.innerHTML).toBe('')
  })

  test('a repeated label replaces the button in place until removed', async () => {
    const calls: string[] = []
    add(object, [
      {label: 'A', onClick: () => calls.push('old')},
      {label: 'B', onClick: () => {}},
    ])
    const remove = add(object, [{label: 'A', onClick: () => calls.push('new')}])
    show()
    expect(labels()).toEqual(['A', 'B'])
    await click('A')
    remove()
    await tick()
    await click('A')
    expect(calls).toEqual(['new', 'old'])
  })

  test('passes the context, and its transaction can be undone', async () => {
    const onClick = jest.fn((c) =>
      c.studio.transaction(({set}: any) => set(c.object.props, {x: 5, y: 6})),
    )
    add(object, [{label: 'Set', onClick}])
    show()
    await click('Set')
    expect(onClick).toHaveBeenCalledWith({
      object,
      sheet,
      project: sheet.project,
      studio,
    })
    await tick()
    expect(object.value).toEqual({x: 5, y: 6})
    undo()
    await tick()
    expect(object.value).toEqual({x: 1, y: 2})
  })

  test('a function builds the buttons again when a value it read changes', async () => {
    add(object, ({object, studio}) => [
      {
        label: `x is ${object.value.x}`,
        disabled: object.value.x === 0,
        onClick: () => studio.transaction(({set}) => set(object.props.x, 0)),
      },
    ])
    show()
    expect(labels()).toEqual(['x is 1'])
    await click('x is 1')
    await tick()
    expect(labels()).toEqual(['x is 0'])
    expect(isOff('x is 0')).toBe(true)
  })

  test('a function runs again after one of its buttons ran', async () => {
    let playing = false
    add(object, () => [
      {
        label: playing ? 'Pause' : 'Play',
        onClick: () => {
          playing = !playing
        },
      },
    ])
    show()
    await click('Play')
    await tick()
    expect(labels()).toEqual(['Pause'])
  })

  test('is disabled while its promise is pending', async () => {
    let finish!: () => void
    const onClick = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    )
    add(object, [{label: 'Load', onClick}])
    show()
    await click('Load')
    await tick()
    expect(isOff('Load')).toBe(true)
    await click('Load')
    expect(onClick).toHaveBeenCalledTimes(1)

    await act(async () => finish())
    await tick()
    expect(isOff('Load')).toBe(false)
  })

  test('stays disabled when its label changes while it runs', async () => {
    let finish!: () => void
    add(object, ({object, studio}) => [
      {
        label: object.value.x === 1 ? 'Open' : 'Close',
        onClick: () => {
          studio.transaction(({set}) => set(object.props.x, 0))
          return new Promise<void>((resolve) => (finish = resolve))
        },
      },
    ])
    show()
    await click('Open')
    await tick()
    expect(isOff('Close')).toBe(true)
    await act(async () => finish())
    await tick()
    expect(isOff('Close')).toBe(false)
  })

  test.each([
    [
      'thrown',
      () => {
        throw new Error('no <b>luck</b>')
      },
    ],
    ['rejected', () => Promise.reject(new Error('no <b>luck</b>'))],
  ])('shows a %s error as a notification', async (_, onClick) => {
    add(object, [{label: 'Break', onClick}])
    show()
    await click('Break')
    await tick()
    expect(isOff('Break')).toBe(false)
    const [notification] = notificationsStore.getSnapshot()
    expect(notification.title).toBe('“Break” failed')
    expect(notification.message).toContain('no &lt;b&gt;luck')
    expect(consoleError).toHaveBeenCalled()
  })

  test('a function that throws only loses its own buttons, and says so once', async () => {
    add(object, [{label: 'A', onClick: () => {}}])
    add(
      () => true,
      ({object}) => {
        throw new Error(`broken${object.value.x > 100 ? '!' : ''}`)
      },
    )
    show()
    expect(labels()).toEqual(['A'])
    expect(notificationsStore.getSnapshot()).toHaveLength(1)
    notificationsStore.clear()
    act(() => studio.transaction(({set}) => set(object.props.x, 50)))
    await tick()
    expect(notificationsStore.getSnapshot()).toHaveLength(0)
  })

  test('rejects a wrong target or button', () => {
    const any = studio as any
    expect(() => any.addDetailsButtons({}, [])).toThrow(/first argument/)
    expect(() => any.addDetailsButtons(object, {label: 'A'})).toThrow(/array/)
    expect(() => any.addDetailsButtons(object, [{label: 'A'}])).toThrow(
      /onClick/,
    )
  })
})

describe('runInPage', () => {
  const bundle = () => (window as any)[globalVariableNames.studioBundle]

  afterEach(() => {
    window.location.hash = ''
    ;(window as any).opener = null
  })

  test('runs in the window that opened the remote editor', async () => {
    const onClick = jest.fn()
    const runDetailsButton = jest.fn()
    add(object, [{label: 'Wobble', runInPage: true, onClick}])
    show()

    await click('Wobble')
    expect(onClick).toHaveBeenCalledTimes(1)

    window.location.hash = '#backstage-editor'
    ;(window as any).opener = {
      closed: false,
      [globalVariableNames.studioBundle]: {runDetailsButton},
    }
    await click('Wobble')
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(runDetailsButton).toHaveBeenCalledWith(object.address, 'Wobble')
  })

  test("the page finds its own button by the object's address", () => {
    const onClick = jest.fn((_context) => 'result')
    add(object, [{label: 'Wobble', onClick}])
    add(sheet, [{label: 'Wobble', onClick}])

    expect(bundle().runDetailsButton({...object.address}, 'Wobble')).toBe(
      'result',
    )
    expect(onClick.mock.calls[0][0].object).toBe(object)
    bundle().runDetailsButton({...sheet.address}, 'Wobble')
    expect(onClick.mock.calls[1][0].object).toBe(undefined)

    expect(() =>
      bundle().runDetailsButton({...object.address, objectKey: 'x'}, 'Wobble'),
    ).toThrow(/no “Wobble” button/)
  })
})
