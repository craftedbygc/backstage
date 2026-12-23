/*
 * @jest-environment jsdom
 */
import '@unseenco/backstage'
import studio, {definePane} from '@unseenco/backstage/studio'
import type {PaneClassDefinition} from '@unseenco/backstage/studio'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from './getStudio'

const mount = () => {}
const extend = (...panes: Array<Partial<PaneClassDefinition<any>>>) =>
  studio.extend(
    {
      id: 'test-extension',
      panes: panes.map((pane) => ({class: 'test-pane', mount, ...pane})),
    },
    {reconfigure: true},
  )
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 50))
const historic = () => val(getStudio().atomP.historic)

it('explains why it cannot open a pane before Studio is initialized', () => {
  extend({})
  expect(() => studio.panes.open('test-pane')).toThrow(/initialize/)
})

describe('once initialized', () => {
  beforeAll(() => studio.initialize({usePersistentStorage: false}))
  afterEach(() => studio.panes.list().forEach((pane) => pane.close()))

  it('opens a single pane once', () => {
    extend({})
    const pane = studio.panes.open('test-pane')
    expect(studio.panes.open('test-pane')).toBe(pane)
    expect(studio.panes.list()).toEqual([pane])
    expect(pane.class).toBe('test-pane')
    expect(() => studio.panes.open('nope')).toThrow(/not registered/)
  })

  it('opens, closes and toggles without undo steps', () => {
    extend({})
    const before = historic()
    studio.panes.toggle('test-pane')
    studio.panes.list()[0].setState({a: 1})
    expect(studio.panes.list('test-pane')).toHaveLength(1)
    studio.panes.toggle('test-pane')
    expect(studio.panes.list('test-pane')).toHaveLength(0)
    expect(historic()).toBe(before)
  })

  it('numbers and offsets several panes of a class', () => {
    extend({multiple: true, title: 'Notes'})
    const [a, b] = [1, 2].map(() => studio.panes.open('test-pane'))
    expect(a.id).not.toBe(b.id)
    expect([a.title, b.title]).toEqual(['Notes', 'Notes 2'])
    const cascades = () =>
      Object.values(getStudio().paneManager.allPanesD.getValue()).map(
        (pane) => pane!.cascade,
      )
    expect(cascades()).toEqual([0, 1])
    a.close()
    expect(studio.panes.open('test-pane').title).toBe('Notes')
    expect(cascades().sort()).toEqual([0, 1])
    studio.panes.close('test-pane')
    expect(studio.panes.list()).toEqual([])
  })

  it('keeps the state of a single pane after closing it', () => {
    extend({defaultState: {query: '', open: true}})
    const pane = studio.panes.open<{query: string; open: boolean}>('test-pane')
    expect(pane.state).toEqual({query: '', open: true})
    expect(pane.state).toBe(pane.state)
    pane.setState({open: true})
    expect(val(getStudio().atomP.ahistoric.paneStates[pane.id as any])).toBe(
      undefined,
    )
    pane.setState({query: 'box'})
    pane.close()
    pane.setState({query: 'ignored'})
    const again = studio.panes.open('test-pane')
    expect(again.state).toEqual({query: 'box', open: true})
    again.setState({query: undefined})
    expect(again.state).toEqual({query: '', open: true})
  })

  it('drops the state of a multiple pane when it closes', () => {
    extend({multiple: true})
    const pane = studio.panes.open('test-pane', {state: {a: 1}})
    expect(pane.state).toEqual({a: 1})
    pane.close()
    expect(studio.panes.open('test-pane').state).toEqual({})
  })

  it('reports state changes, and only those', async () => {
    extend({})
    const pane = studio.panes.open<{a?: number}>('test-pane', {state: {a: 1}})
    const fn = jest.fn()
    const stop = pane.onStateChange(fn)
    pane.setState({a: 1})
    await nextTick()
    fn.mockClear()
    pane.title = 'other'
    pane.setState({a: 1})
    await nextTick()
    expect(fn).not.toHaveBeenCalled()
    pane.setState({a: 2})
    await nextTick()
    expect(fn.mock.calls).toEqual([[{a: 2}]])
    stop()
    pane.setState({a: 3})
    await nextTick()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('reports opening and closing, and only those', async () => {
    extend({})
    const fn = jest.fn()
    const stop = studio.panes.onChange(fn)
    expect(fn.mock.calls).toEqual([[[]]])
    const pane = studio.panes.open('test-pane')
    await nextTick()
    expect(fn).toHaveBeenLastCalledWith([pane])
    pane.setState({a: Math.random()})
    pane.title = 'other'
    await nextTick()
    expect(fn).toHaveBeenCalledTimes(2)
    pane.close()
    await nextTick()
    expect(fn).toHaveBeenLastCalledWith([])
    stop()
  })

  it('warns once about a large state', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    extend({multiple: true})
    const pane = studio.panes.open('test-pane')
    pane.setState({a: 'x'.repeat(150_000)})
    pane.setState({a: 'y'.repeat(150_000)})
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('brings open panes back with a definition that went away', () => {
    const remove = extend({})
    const pane = studio.panes.open('test-pane', {state: {a: 1}})
    remove()
    expect(studio.panes.list()).toEqual([])
    const removeNewer = extend({})
    expect(studio.panes.list()).toEqual([pane])
    // From the extension before this one, so it does nothing.
    remove()
    expect(studio.panes.list()).toEqual([pane])
    extend({class: 'other-pane'})
    expect(studio.panes.list()).toEqual([])
    removeNewer()
    extend({})
    expect(pane.state).toEqual({a: 1})
  })
})

it('infers the type of the state from defaultState', () => {
  definePane({
    class: 'typed-pane',
    defaultState: {query: '', count: 0},
    mount({pane}) {
      const query: string = pane.state.query
      pane.setState({count: query.length})
      // @ts-expect-error not a number
      pane.setState({count: 'one'})
      // @ts-expect-error not in the state
      pane.setState({other: 1})
    },
  })
})
