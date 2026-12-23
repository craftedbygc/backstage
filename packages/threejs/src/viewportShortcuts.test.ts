/*
 * @jest-environment jsdom
 */
import {setupViewportShortcuts} from './viewportShortcuts'
import type {ViewportShortcuts} from './viewportShortcuts'

function setup(
  overrides: Partial<Parameters<typeof setupViewportShortcuts>[0]> = {},
) {
  const target = document.createElement('div')
  document.body.append(target)
  const calls = {
    frame: jest.fn(() => true),
    mode: jest.fn(),
    escape: jest.fn(() => true),
  }
  const shortcuts = setupViewportShortcuts({
    target,
    isOrbitMode: () => true,
    isGizmoActive: () => false,
    onFrame: calls.frame,
    onTransformMode: calls.mode,
    onEscape: calls.escape,
    ...overrides,
  })
  return {target, calls, shortcuts}
}

function press(
  key: string,
  init: KeyboardEventInit = {},
  on: EventTarget = document.body,
) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  })
  on.dispatchEvent(event)
  return event
}

const enter = (target: HTMLElement) =>
  target.dispatchEvent(new Event('pointerenter'))
const leave = (target: HTMLElement) =>
  target.dispatchEvent(new Event('pointerleave'))

describe('setupViewportShortcuts', () => {
  let active: ViewportShortcuts | undefined
  afterEach(() => {
    active?.dispose()
    active = undefined
    document.body.innerHTML = ''
  })

  it('handles F, W/E/R and Escape while the pointer is over the canvas', () => {
    const {target, calls, shortcuts} = setup()
    active = shortcuts
    enter(target)

    const f = press('f')
    expect(calls.frame).toHaveBeenCalledTimes(1)
    expect(f.defaultPrevented).toBe(true)
    press('F')
    expect(calls.frame).toHaveBeenCalledTimes(2)

    press('w')
    press('e')
    press('R')
    expect(calls.mode.mock.calls).toEqual([
      ['translate'],
      ['rotate'],
      ['scale'],
    ])

    expect(press('Escape').defaultPrevented).toBe(true)
    expect(calls.escape).toHaveBeenCalledTimes(1)
  })

  it('stops the event so other listeners do not also react', () => {
    const {target, shortcuts} = setup()
    active = shortcuts
    enter(target)
    const other = jest.fn()
    document.body.addEventListener('keydown', other)
    press('w')
    expect(other).not.toHaveBeenCalled()
    press('q')
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('ignores keys when the pointer is elsewhere or has left', () => {
    const {target, calls, shortcuts} = setup()
    active = shortcuts
    expect(press('f').defaultPrevented).toBe(false)
    enter(target)
    leave(target)
    press('w')
    expect(calls.frame).not.toHaveBeenCalled()
    expect(calls.mode).not.toHaveBeenCalled()
  })

  it('ignores keys outside orbit mode, during a gizmo drag and on key repeat', () => {
    let orbit = false
    let dragging = false
    const {target, calls, shortcuts} = setup({
      isOrbitMode: () => orbit,
      isGizmoActive: () => dragging,
    })
    active = shortcuts
    enter(target)
    press('w')
    orbit = true
    dragging = true
    press('w')
    dragging = false
    press('w', {repeat: true})
    expect(calls.mode).not.toHaveBeenCalled()
    press('w')
    expect(calls.mode).toHaveBeenCalledTimes(1)
  })

  it('ignores modifier combinations', () => {
    const {target, calls, shortcuts} = setup()
    active = shortcuts
    enter(target)
    for (const init of [{ctrlKey: true}, {metaKey: true}, {altKey: true}]) {
      expect(press('f', init).defaultPrevented).toBe(false)
    }
    expect(calls.frame).not.toHaveBeenCalled()
  })

  it('ignores typing in inputs, textareas, selects and contenteditable', () => {
    const {target, calls, shortcuts} = setup()
    active = shortcuts
    enter(target)
    for (const tag of ['input', 'textarea', 'select']) {
      const el = document.createElement(tag)
      document.body.append(el)
      expect(press('f', {}, el).defaultPrevented).toBe(false)
    }
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const inner = document.createElement('span')
    editable.append(inner)
    document.body.append(editable)
    expect(press('w', {}, inner).defaultPrevented).toBe(false)
    expect(calls.frame).not.toHaveBeenCalled()
    expect(calls.mode).not.toHaveBeenCalled()
  })

  it('sees an input inside a shadow root (the event is retargeted to its host)', () => {
    const {target, calls, shortcuts} = setup()
    active = shortcuts
    enter(target)
    const host = document.createElement('div')
    document.body.append(host)
    const root = host.attachShadow({mode: 'open'})
    const input = document.createElement('input')
    root.append(input)
    const event = press('e', {}, input)
    expect(event.defaultPrevented).toBe(false)
    expect(calls.mode).not.toHaveBeenCalled()
  })

  it('does not consume a key that had nothing to do', () => {
    const {target, shortcuts} = setup({
      onFrame: () => false,
      onEscape: () => false,
    })
    active = shortcuts
    enter(target)
    expect(press('f').defaultPrevented).toBe(false)
    expect(press('Escape').defaultPrevented).toBe(false)
  })

  it('stops listening on dispose', () => {
    const {target, calls, shortcuts} = setup()
    enter(target)
    shortcuts.dispose()
    press('w')
    expect(calls.mode).not.toHaveBeenCalled()
  })
})
