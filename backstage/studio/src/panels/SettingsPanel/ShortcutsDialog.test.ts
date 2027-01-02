/*
 * @jest-environment jsdom
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {
  setKeyboardShortcutsEnabled,
  setShortcutTurnedOff,
  shortcuts,
} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {setStudioLayout} from '@unseenco/backstage/studio/utils/studioLayout'
import {ShortcutsRow} from './ShortcutsDialog'

jest.mock('@unseenco/backstage/studio/remoteVersions/remoteVersions', () => ({
  versionPlaces: () => [],
}))

// Loosely typed: children go in as arguments, which the props types require.
const h = React.createElement as (...args: any[]) => React.ReactElement

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let host: HTMLDivElement
let layer: HTMLDivElement
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  layer = document.createElement('div')
  const app = document.createElement('div')
  document.body.append(host, layer)
  host.appendChild(app)
  root = createRoot(app)
  act(() => {
    root.render(
      h(ProvideStudioPortalContainer, {container: layer}, h(ShortcutsRow)),
    )
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  layer.remove()
  setKeyboardShortcutsEnabled(true)
  setShortcutTurnedOff('playPause', false)
  setStudioLayout()
})

function open() {
  act(() => host.querySelector('button')!.click())
}

const listed = () =>
  Array.from(layer.querySelectorAll('[data-shortcut]')).map((el) =>
    el.getAttribute('data-shortcut'),
  )
const off = () =>
  Array.from(layer.querySelectorAll('[data-shortcut][data-off]')).map((el) =>
    el.getAttribute('data-shortcut'),
  )

const lite = isBackstageLiteStudio()

test('lists every shortcut this Studio has', () => {
  open()
  const expected = shortcuts.filter(
    (s) =>
      // No versions are set up here.
      s.id !== 'toggleVersions' &&
      !(lite && (s.scope === 'sequencer' || s.id === 'toggleSequencer')),
  )
  expect(listed()).toEqual(expected.map((s) => s.id))
  expect(off()).toEqual([])
})

test('leaves out the outline’s shortcut when there is one pane', () => {
  setStudioLayout('single-pane')
  open()
  expect(listed()).not.toContain('toggleOutline')
})

test('marks what the site turned off', () => {
  setShortcutTurnedOff('playPause', true)
  open()
  expect(off()).toEqual(lite ? [] : ['playPause'])
})

test('marks everything when all shortcuts are off', () => {
  setKeyboardShortcutsEnabled(false)
  open()
  expect(off()).toEqual(listed())
})

test('closes on Escape', async () => {
  open()
  const dialog = layer.querySelector('[role="dialog"]')!
  await act(async () => {
    dialog.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    )
    await new Promise((r) => setTimeout(r, 20))
  })
  expect(layer.querySelector('[role="dialog"]')).toBeNull()
})
