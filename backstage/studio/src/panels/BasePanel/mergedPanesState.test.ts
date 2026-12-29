import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {
  PanelPosition,
  StudioAhistoricState,
} from '@unseenco/backstage/studio/store/types'
import {
  mergePanes,
  moveTab,
  showTab,
  shownTab,
  splitOff,
} from './mergedPanesState'

const id = (name: string) => name as UIPanelId
const origin: PanelPosition = {
  unit: 'px',
  edges: {
    left: {from: 'screenLeft', distance: 10},
    right: {from: 'screenLeft', distance: 330},
    top: {from: 'screenTop', distance: 10},
    bottom: {from: 'screenTop', distance: 430},
  },
}

type State = Pick<StudioAhistoricState, 'mergedPanes'>
const merge = (state: State, into: string, target: string, panels: string[]) =>
  mergePanes(state, {
    into: id(into),
    target: id(target),
    origin,
    panels: panels.map(id),
    active: id(panels[panels.length - 1]),
  })
const tabs = ({mergedPanes}: State) =>
  Object.fromEntries(
    Object.entries(mergedPanes ?? {}).map(([key, merged]) => [
      key,
      [merged!.panels.join(' '), merged!.active],
    ]),
  )

it('makes the target the first tab, and shows the one that was dropped', () => {
  const state: State = {}
  merge(state, 'm1', 'a', ['b'])
  merge(state, 'm1', 'm1', ['c'])
  expect(tabs(state)).toEqual({m1: ['a b c', 'c']})
})

it('moves panes between merged ones, and drops one that ends up empty', () => {
  const state: State = {}
  merge(state, 'm1', 'a', ['b'])
  merge(state, 'm2', 'c', ['b'])
  expect(tabs(state)).toEqual({m1: ['a', 'a'], m2: ['c b', 'b']})
  merge(state, 'm2', 'm2', ['a'])
  expect(tabs(state)).toEqual({m2: ['c b a', 'a']})
})

it('shows the next tab when the open one is split off', () => {
  const state: State = {}
  merge(state, 'm1', 'a', ['b', 'c'])
  showTab(state, id('b'))
  splitOff(state, id('b'))
  expect(tabs(state)).toEqual({m1: ['a c', 'c']})
  splitOff(state, id('c'))
  expect(tabs(state)).toEqual({m1: ['a', 'a']})
})

it('moves a tab next to another, and not into another merged pane', () => {
  const state: State = {}
  merge(state, 'm1', 'a', ['b', 'c'])
  merge(state, 'm2', 'd', ['e'])
  const order = () => state.mergedPanes![id('m1')]!.panels.join(' ')
  moveTab(state, id('a'), 'after', id('b'))
  expect(order()).toBe('b a c')
  // Again, as a transaction runs its callback twice.
  moveTab(state, id('a'), 'after', id('b'))
  expect(order()).toBe('b a c')
  moveTab(state, id('c'), 'before', id('b'))
  expect(order()).toBe('c b a')
  moveTab(state, id('a'), 'before', id('d'))
  expect(order()).toBe('c b a')
})

it('shows the open tab next to a closed one', () => {
  const panels = ['a', 'b', 'c'].map(id)
  const shown = (active: string | undefined, ...open: string[]) =>
    shownTab(panels, active ? id(active) : undefined, (panel) =>
      open.includes(panel),
    )
  expect(shown('b', 'a', 'b', 'c')).toBe('b')
  expect(shown('b', 'a', 'c')).toBe('c')
  expect(shown('c', 'a', 'b')).toBe('b')
  expect(shown(undefined, 'b')).toBe('b')
  expect(shown('a')).toBeUndefined()
})
