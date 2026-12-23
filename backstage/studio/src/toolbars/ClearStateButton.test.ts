/*
 * @jest-environment jsdom
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import ClearStateButton from './ClearStateButton'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})

async function press(el: Element) {
  const init = {bubbles: true, cancelable: true, composed: true, detail: 1}
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    act(() => void el.dispatchEvent(new MouseEvent(type, init)))
  }
  act(() => void el.dispatchEvent(new MouseEvent('click', init)))
  await act(() => new Promise((r) => setTimeout(r, 50)))
}

test('the button closes the question it asks, without opening its menu', async () => {
  const app = document.body.appendChild(document.createElement('div'))
  const layer = document.body.appendChild(document.createElement('div'))
  root = createRoot(app)
  act(() =>
    root.render(
      React.createElement(ProvideStudioPortalContainer, {
        container: layer,
        children: React.createElement(ClearStateButton),
      }),
    ),
  )
  const button = app.querySelector('button')!
  await press(button)
  await press(layer.querySelector('.item')!)
  expect(layer.querySelector('.surface')).not.toBeNull()
  expect(layer.querySelector('.menu')).toBeNull()

  await press(button)
  expect(layer.querySelector('.surface')).toBeNull()
  expect(layer.querySelector('.menu')).toBeNull()

  await press(button)
  expect(layer.querySelector('.menu')).not.toBeNull()
})
