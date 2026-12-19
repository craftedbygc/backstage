/*
 * @jest-environment jsdom
 */
/**
 * Base UI inside Studio's shadow root: popups portal into the shadow root's
 * portal layer, take focus there, close on Escape and on outside presses,
 * stay open when pressed inside, and hand focus back to their trigger.
 *
 * These are the cases that break when a library reads `event.target` or
 * `document.activeElement` without looking through shadow roots.
 */
import React from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {act} from 'react-dom/test-utils'
import {Popover} from '@base-ui/react/popover'
import {Dialog} from '@base-ui/react/dialog'
import {
  ProvideStudioPortalContainer,
  useStudioPortalContainer,
} from './studioPortal'

const h = React.createElement

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

if (typeof (globalThis as any).ResizeObserver === 'undefined') {
  ;(globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

let host: HTMLDivElement
let shadow: ShadowRoot
let portalLayer: HTMLDivElement
let appEl: HTMLDivElement
let outside: HTMLButtonElement
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  shadow = host.attachShadow({mode: 'open'})
  appEl = document.createElement('div')
  portalLayer = document.createElement('div')
  portalLayer.id = 'portal-layer'
  outside = document.createElement('button')
  outside.textContent = 'Outside'
  shadow.append(appEl, portalLayer, outside)
  root = createRoot(appEl)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

/** What a real press dispatches, composed so it crosses the shadow boundary. */
function press(el: Element) {
  const init = {bubbles: true, cancelable: true, composed: true, button: 0}
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    el.dispatchEvent(new MouseEvent(type, init))
  }
  el.dispatchEvent(new MouseEvent('click', init))
}

function keydown(el: Element, key: string) {
  el.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  )
}

/** Lets Base UI's effects, timers and animation frames settle. */
async function settle() {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
  }
}

const PopoverExample = () => {
  const container = useStudioPortalContainer()
  return h(
    Popover.Root,
    null,
    h(Popover.Trigger, {'data-testid': 'trigger'} as any, 'Open'),
    h(
      Popover.Portal,
      {container},
      h(
        Popover.Positioner,
        null,
        h(
          Popover.Popup,
          {'data-testid': 'popup'} as any,
          h('input', {'data-testid': 'field', 'aria-label': 'Name'}),
          h(Popover.Close, {'data-testid': 'close'} as any, 'Close'),
        ),
      ),
    ),
  )
}

const DialogExample = () => {
  const container = useStudioPortalContainer()
  return h(
    Dialog.Root,
    null,
    h(Dialog.Trigger, {'data-testid': 'trigger'} as any, 'Open'),
    h(
      Dialog.Portal,
      {container},
      h(Dialog.Backdrop, {'data-testid': 'backdrop'} as any),
      h(
        Dialog.Popup,
        {'data-testid': 'popup'} as any,
        h(Dialog.Title, null, 'Clear state'),
        h('button', {'data-testid': 'confirm'}, 'Clear'),
        h(Dialog.Close, {'data-testid': 'close'} as any, 'Cancel'),
      ),
    ),
  )
}

async function render(Example: React.FC) {
  act(() => {
    root.render(
      h(ProvideStudioPortalContainer, {
        container: portalLayer,
        children: h(Example),
      }),
    )
  })
  await settle()
}

const q = (id: string) =>
  shadow.querySelector<HTMLElement>(`[data-testid="${id}"]`)

async function open() {
  const trigger = q('trigger')!
  act(() => trigger.focus())
  act(() => press(trigger))
  await settle()
  return trigger
}

describe('Base UI in a shadow root', () => {
  test('a popover portals into the shadow root, not the document', async () => {
    await render(PopoverExample)
    await open()

    const popup = q('popup')
    expect(popup).not.toBeNull()
    expect(portalLayer.contains(popup)).toBe(true)
    expect(document.querySelector('[data-testid="popup"]')).toBeNull()
  })

  test('a popover takes focus inside the shadow root', async () => {
    await render(PopoverExample)
    await open()

    const popup = q('popup')!
    expect(document.activeElement).toBe(host)
    expect(popup.contains(shadow.activeElement)).toBe(true)
  })

  test('Escape closes a popover and returns focus to its trigger', async () => {
    await render(PopoverExample)
    const trigger = await open()

    act(() => keydown(shadow.activeElement!, 'Escape'))
    await settle()

    expect(q('popup')).toBeNull()
    expect(shadow.activeElement).toBe(trigger)
  })

  test('pressing inside the popover keeps it open', async () => {
    await render(PopoverExample)
    await open()

    act(() => press(q('field')!))
    await settle()

    expect(q('popup')).not.toBeNull()
  })

  test('pressing outside the popover, in the shadow root, closes it', async () => {
    await render(PopoverExample)
    await open()

    act(() => press(outside))
    await settle()

    expect(q('popup')).toBeNull()
  })

  test('pressing the host page outside Studio closes it', async () => {
    await render(PopoverExample)
    await open()

    const pageButton = document.createElement('button')
    document.body.appendChild(pageButton)
    act(() => press(pageButton))
    await settle()

    expect(q('popup')).toBeNull()
    pageButton.remove()
  })

  test('a dialog traps focus in the shadow root and Close returns it', async () => {
    await render(DialogExample)
    const trigger = await open()

    const popup = q('popup')!
    expect(portalLayer.contains(popup)).toBe(true)
    expect(popup.contains(shadow.activeElement)).toBe(true)

    act(() => press(q('confirm')!))
    await settle()
    expect(q('popup')).not.toBeNull()

    act(() => press(q('close')!))
    await settle()
    expect(q('popup')).toBeNull()
    expect(shadow.activeElement).toBe(trigger)
  })

  test('the container waits for the portal layer instead of using document.body', async () => {
    act(() => {
      root.render(
        h(ProvideStudioPortalContainer, {
          container: null,
          children: h(PopoverExample),
        }),
      )
    })
    await settle()
    await open()

    expect(document.body.querySelector('[data-testid="popup"]')).toBeNull()
    expect(q('popup')).toBeNull()
  })
})
