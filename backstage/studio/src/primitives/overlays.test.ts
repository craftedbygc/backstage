/*
 * @jest-environment jsdom
 */
/**
 * Studio's overlay primitives inside a shadow root, as in Studio: each portals
 * into the portal layer, opens and closes the way its Base UI part does, and
 * calls back into Studio code. (CSS modules map to their own class names in
 * Jest, so `.menu` is the menu popup.)
 */
import React from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {act} from 'react'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {Button} from './Button/Button'
import {IconButton} from './IconButton/IconButton'
import {Tooltip} from './Tooltip/Tooltip'
import {
  Menu,
  MenuHeader,
  MenuItem,
  MenuSeparator,
  PointerMenu,
} from './Menu/Menu'
import {Popover} from './Popover/Popover'
import {AlertDialog, Dialog} from './Dialog/Dialog'

// Loosely typed: children go in as arguments, which the props types require.
const h = React.createElement as (...args: any[]) => React.ReactElement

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
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  shadow = host.attachShadow({mode: 'open'})
  appEl = document.createElement('div')
  portalLayer = document.createElement('div')
  shadow.append(appEl, portalLayer)
  root = createRoot(appEl)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function press(el: Element) {
  const init = {bubbles: true, cancelable: true, composed: true, button: 0}
  act(() => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      el.dispatchEvent(new MouseEvent(type, init))
    }
    el.dispatchEvent(new MouseEvent('click', init))
  })
}

function keydown(el: Element, key: string) {
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    )
  })
}

async function settle() {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
  }
}

async function render(node: React.ReactElement) {
  act(() => {
    root.render(
      h(ProvideStudioPortalContainer, {container: portalLayer, children: node}),
    )
  })
  await settle()
}

const inLayer = (selector: string) =>
  portalLayer.querySelector<HTMLElement>(selector)
const trigger = () => appEl.querySelector<HTMLElement>('button')!

describe('Tooltip', () => {
  test('shows its text and shortcut in the portal layer when open', async () => {
    await render(
      h(
        Tooltip,
        {content: 'Save version', shortcut: '⌘S', open: true},
        h(IconButton, {label: 'Save version'}, 'S'),
      ),
    )
    const tip = inLayer('.tip')
    expect(tip?.textContent).toContain('Save version')
    expect(tip?.querySelector('kbd')?.getAttribute('aria-label')).toBe('⌘S')
    // The trigger keeps its own element and name.
    expect(trigger().getAttribute('aria-label')).toBe('Save version')
  })

  test('renders nothing in the layer while closed or disabled', async () => {
    await render(
      h(
        Tooltip,
        {content: 'Hidden', disabled: true, open: true},
        h(Button, null, 'Hover me'),
      ),
    )
    expect(inLayer('.tip')).toBeNull()
  })
})

describe('Menu', () => {
  test('opens from its trigger, runs the picked item and closes', async () => {
    const onCopy = jest.fn()
    const onDelete = jest.fn()
    await render(
      h(
        Menu,
        {trigger: h(Button, null, 'More')},
        h(MenuItem, {onClick: onCopy, shortcut: '⌘C'}, 'Copy'),
        h(MenuSeparator),
        h(MenuItem, {onClick: onDelete, variant: 'danger'}, 'Delete'),
        h(MenuItem, {disabled: true}, 'Paste'),
      ),
    )
    expect(inLayer('.menu')).toBeNull()

    press(trigger())
    await settle()
    const menu = inLayer('.menu')
    expect(menu).not.toBeNull()
    const items = Array.from(menu!.querySelectorAll<HTMLElement>('.item'))
    expect(items.map((i) => i.textContent)).toEqual([
      'CopyC', // ⌘ is drawn as an icon
      'Delete',
      'Paste',
    ])
    expect(items[1].getAttribute('data-variant')).toBe('danger')
    expect(items[2].hasAttribute('data-disabled')).toBe(true)

    press(items[0])
    await settle()
    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(inLayer('.menu')).toBeNull()
  })

  test('closes on Escape and returns focus to the trigger', async () => {
    await render(
      h(Menu, {trigger: h(Button, null, 'More')}, h(MenuItem, null, 'Copy')),
    )
    press(trigger())
    await settle()
    const menu = inLayer('.menu')!
    keydown(menu, 'Escape')
    await settle()
    expect(inLayer('.menu')).toBeNull()
    expect(shadow.activeElement).toBe(trigger())
  })
})

describe('PointerMenu', () => {
  function renderAt(onClose: () => void, onCopy: () => void) {
    return render(
      h(
        PointerMenu,
        {point: {clientX: 120, clientY: 80}, onClose},
        h(MenuHeader, null, 'Keyframe'),
        h(MenuItem, {onClick: onCopy}, 'Copy'),
        h(MenuItem, {disabled: true}, 'Paste'),
      ),
    )
  }

  test('opens without a trigger and asks to close once an item runs', async () => {
    const onClose = jest.fn()
    const onCopy = jest.fn()
    await renderAt(onClose, onCopy)
    const menu = inLayer('.menu')
    expect(menu).not.toBeNull()
    expect(menu!.textContent).toContain('Keyframe')
    const items = Array.from(menu!.querySelectorAll<HTMLElement>('.item'))
    expect(items.map((i) => i.textContent)).toEqual(['Copy', 'Paste'])

    press(items[0])
    await settle()
    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalled()
  })

  test('asks to close on Escape', async () => {
    const onClose = jest.fn()
    await renderAt(onClose, jest.fn())
    keydown(inLayer('.menu')!, 'Escape')
    await settle()
    expect(onClose).toHaveBeenCalled()
  })
})

describe('Popover', () => {
  test('opens with its title, body and footer, and closes on its close button', async () => {
    await render(
      h(
        Popover,
        {
          trigger: h(Button, null, 'Clear state'),
          title: 'Clear state?',
          closeButton: true,
          footer: h(Button, {variant: 'danger'}, 'Clear'),
        },
        h('p', null, 'This can’t be undone.'),
      ),
    )
    press(trigger())
    await settle()
    const pop = inLayer('.surface')!
    expect(pop.querySelector('.title')?.textContent).toBe('Clear state?')
    expect(pop.querySelector('.body')?.textContent).toBe(
      'This can’t be undone.',
    )
    expect(pop.querySelector('.foot')?.textContent).toBe('Clear')

    press(pop.querySelector('[aria-label="Close"]')!)
    await settle()
    expect(inLayer('.surface')).toBeNull()
  })

  test('closes when its opener is pressed again, or on a press elsewhere', async () => {
    const Example = () => {
      const [open, setOpen] = React.useState(false)
      const opener = React.useRef<HTMLButtonElement>(null)
      return h(
        'div',
        null,
        h(Button, {ref: opener, onClick: () => setOpen(!open)}, 'Account'),
        h(Popover, {open, onOpenChange: setOpen, opener}, 'Signed in'),
        h('p', null, 'Elsewhere'),
      )
    }
    await render(h(Example))
    press(trigger())
    await settle()
    expect(inLayer('.surface')).not.toBeNull()
    press(trigger())
    await settle()
    expect(inLayer('.surface')).toBeNull()

    press(trigger())
    await settle()
    expect(inLayer('.surface')).not.toBeNull()
    press(appEl.querySelector('p')!)
    await settle()
    expect(inLayer('.surface')).toBeNull()
  })
})

describe('Dialog', () => {
  const Example = ({Kind}: {Kind: typeof Dialog}) => {
    const [open, setOpen] = React.useState(true)
    return h(Kind, {
      open,
      onOpenChange: setOpen,
      title: 'Load from disk?',
      description: 'The file changed on disk.',
      footer: h(Button, {'data-testid': 'keep'} as any, 'Keep mine'),
    })
  }

  test('is labelled by its title and description and closes on Escape', async () => {
    await render(h(Example, {Kind: Dialog}))
    const popup = inLayer('[role="dialog"]')!
    const labelledBy = popup.getAttribute('aria-labelledby')!
    expect(shadow.getElementById(labelledBy)?.textContent).toBe(
      'Load from disk?',
    )
    const describedBy = popup.getAttribute('aria-describedby')!
    expect(shadow.getElementById(describedBy)?.textContent).toBe(
      'The file changed on disk.',
    )
    expect(popup.contains(shadow.activeElement)).toBe(true)

    keydown(popup, 'Escape')
    await settle()
    expect(inLayer('[role="dialog"]')).toBeNull()
  })

  test('an alert dialog stays open when its backdrop is pressed', async () => {
    await render(h(Example, {Kind: AlertDialog}))
    expect(inLayer('[role="alertdialog"]')).not.toBeNull()
    press(inLayer('.backdrop')!)
    await settle()
    expect(inLayer('[role="alertdialog"]')).not.toBeNull()
  })
})
