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
import {shortcutsDialogOpen} from '@unseenco/backstage/studio/settings/settingsStore'
import {ShortcutsDialog, ShortcutsRow} from './ShortcutsDialog'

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
      h(
        ProvideStudioPortalContainer,
        {container: layer},
        h(ShortcutsRow),
        h(ShortcutsDialog),
      ),
    )
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  layer.remove()
  shortcutsDialogOpen.set(false)
  setKeyboardShortcutsEnabled(true)
  setShortcutTurnedOff('playPause', false)
  setStudioLayout()
})

/** Studio's values reach React a frame later. */
const frame = () => new Promise((r) => setTimeout(r, 20))

async function open() {
  await act(async () => {
    host.querySelector('button')!.click()
    await frame()
  })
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

test('lists every shortcut this Studio has', async () => {
  await open()
  const expected = shortcuts.filter(
    (s) =>
      // No versions are set up here.
      s.id !== 'toggleVersions' &&
      !(lite && (s.scope === 'sequencer' || s.id === 'toggleSequencer')),
  )
  expect(listed()).toEqual(expected.map((s) => s.id))
  expect(off()).toEqual([])
})

test('leaves out the outline’s shortcut when there is one pane', async () => {
  setStudioLayout('single-pane')
  await open()
  expect(listed()).not.toContain('toggleOutline')
})

test('marks what the site turned off', async () => {
  setShortcutTurnedOff('playPause', true)
  await open()
  expect(off()).toEqual(lite ? [] : ['playPause'])
})

test('marks everything when all shortcuts are off', async () => {
  setKeyboardShortcutsEnabled(false)
  await open()
  expect(off()).toEqual(listed())
})

test('closes on Escape', async () => {
  await open()
  const dialog = layer.querySelector('[role="dialog"]')!
  await act(async () => {
    dialog.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    )
    await frame()
  })
  expect(layer.querySelector('[role="dialog"]')).toBeNull()
})
