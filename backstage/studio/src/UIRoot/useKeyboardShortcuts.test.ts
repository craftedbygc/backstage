/*
 * @jest-environment jsdom
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {shortcutsDialogOpen} from '@unseenco/backstage/studio/settings/settingsStore'
import {setKeyboardShortcutsEnabled} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {setStudioLayout} from '@unseenco/backstage/studio/utils/studioLayout'
import {Atom} from '@unseenco/backstage/dataverse'
import {setStudio} from '@unseenco/backstage/studio/getStudio'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import useKeyboardShortcuts from './useKeyboardShortcuts'

setStudio({
  atomP: new Atom({ahistoric: {visibilityState: 'everythingIsVisible'}})
    .pointer,
} as unknown as Studio)

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const Harness = () => {
  useKeyboardShortcuts()
  return null
}

let root: Root

beforeEach(() => {
  root = createRoot(document.createElement('div'))
  act(() => root.render(React.createElement(Harness)))
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
  shortcutsDialogOpen.set(false)
  setKeyboardShortcutsEnabled(true)
  setStudioLayout()
})

/** Whether pressing `?` on the element opened the list. */
function press(target: Element = document.body, shiftKey = true) {
  shortcutsDialogOpen.set(false)
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: '?',
      shiftKey,
      bubbles: true,
      composed: true,
    }),
  )
  return shortcutsDialogOpen.get()
}

test('? lists the shortcuts, however the layout types it', () => {
  expect(press()).toBe(true)
  expect(press(document.body, false)).toBe(true)
})

test('? is left to fields and to the page’s controls', () => {
  document.body.innerHTML = '<input><textarea></textarea><button></button>'
  for (const el of Array.from(document.body.children)) {
    expect(press(el)).toBe(false)
  }
})

test('? does nothing once shortcuts are turned off', () => {
  setKeyboardShortcutsEnabled(false)
  expect(press()).toBe(false)
})

test('a site’s visitors don’t get ?', () => {
  setStudioLayout('details-only')
  expect(press()).toBe(false)
})
