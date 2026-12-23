/*
 * @jest-environment jsdom
 *
 * What an extension's pane may do to Studio: throw, or leave its content
 * behind, without breaking anything around it.
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import type {PaneClassDefinition} from '@unseenco/backstage/studio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import ExtensionPaneWrapper from './ExtensionPaneWrapper'

const h = React.createElement

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const StudioStandIn: React.FC = () => {
  const panes = useVal(getStudio().paneManager.allPanesD)
  return h(
    'main',
    null,
    h('p', null, 'the rest of Studio'),
    ...Object.values(panes).map((paneInstance) =>
      h(ExtensionPaneWrapper, {
        key: paneInstance!.instanceId,
        paneInstance: paneInstance!,
      }),
    ),
  )
}

let container: HTMLDivElement
let root: Root
let logged: jest.SpyInstance

/** Pane changes reach React on Studio's next tick. */
const settle = (fn: () => void) =>
  act(async () => {
    fn()
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const define = (mount: PaneClassDefinition['mount']) =>
  studio.extend(
    {id: 'test-extension', panes: [{class: 'test-pane', mount}]},
    {reconfigure: true},
  )

const marker = (text: string) => {
  const el = document.createElement('i')
  el.textContent = text
  return el
}
const markers = () =>
  Array.from(container.querySelectorAll('i'), (el) => el.textContent)
const button = (name: string) =>
  Array.from(container.querySelectorAll('button')).find(
    (el) => el.textContent === name || el.getAttribute('aria-label') === name,
  )!

beforeAll(() => {
  // jsdom has none; the error card's scroll area makes one.
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  return studio.initialize({usePersistentStorage: false})
})

beforeEach(async () => {
  logged = jest.spyOn(console, 'error').mockImplementation(() => {})
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(h(StudioStandIn)))
})

afterEach(async () => {
  await settle(() => studio.panes.list().forEach((pane) => pane.close()))
  act(() => root.unmount())
  container.remove()
  logged.mockRestore()
})

it('shows an error in the pane when mount throws, and keeps Studio', async () => {
  const boom = new Error('boom')
  let broken = true
  define(({node}) => {
    node.append(marker('half built'))
    if (broken) throw boom
    return () => {}
  })
  await settle(() => studio.panes.open('test-pane'))

  expect(container.textContent).toContain('the rest of Studio')
  expect(container.querySelector('[role=alert]')!.textContent).toContain('boom')
  expect(logged).toHaveBeenCalledWith(boom)

  broken = false
  await settle(() => button('Reload pane').click())
  expect(container.querySelector('[role=alert]')).toBeNull()
  // The failed attempt's content is gone.
  expect(markers()).toEqual(['half built'])
})

it('can close a pane whose mount throws', async () => {
  define(() => {
    throw new Error('boom')
  })
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => button('Close pane').click())
  expect(container.querySelector('[role=alert]')).toBeNull()
  expect(container.textContent).toBe('the rest of Studio')
})

it('can close it from the error card too', async () => {
  define(() => {
    throw new Error('boom')
  })
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => button('Close').click())
  expect(container.textContent).toBe('the rest of Studio')
})

it('keeps Studio when the cleanup throws', async () => {
  const boom = new Error('cleanup')
  define(({node}) => {
    node.append(marker('pane'))
    return () => {
      throw boom
    }
  })
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => button('Close pane').click())
  expect(container.textContent).toBe('the rest of Studio')
  expect(logged).toHaveBeenCalledWith(boom)
})

it('replaces the content on hot reload, even if cleanup leaves it', async () => {
  const cleanup = jest.fn()
  define(({node}) => (node.append(marker('v1')), cleanup))
  await settle(() => studio.panes.open('test-pane'))
  expect(markers()).toEqual(['v1'])

  await settle(() => define(({node}) => (node.append(marker('v2')), () => {})))
  expect(cleanup).toHaveBeenCalledTimes(1)
  expect(markers()).toEqual(['v2'])
})

it('recovers when a hot reload fixes a pane that threw', async () => {
  define(() => {
    throw new Error('boom')
  })
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => define(({node}) => (node.append(marker('v2')), () => {})))
  expect(container.querySelector('[role=alert]')).toBeNull()
  expect(markers()).toEqual(['v2'])
})

describe('async mount', () => {
  it('shows an error when it rejects', async () => {
    define(async () => {
      throw new Error('late boom')
    })
    await settle(() => studio.panes.open('test-pane'))
    expect(container.querySelector('[role=alert]')!.textContent).toContain(
      'late boom',
    )
  })

  it('cleans up at once if the pane closed before it was done', async () => {
    const cleanup = jest.fn()
    let finish!: () => void
    define(async () => {
      await new Promise<void>((resolve) => (finish = resolve))
      return cleanup
    })
    await settle(() => studio.panes.open('test-pane'))
    await settle(() => studio.panes.close('test-pane'))
    expect(cleanup).not.toHaveBeenCalled()
    await settle(() => finish())
    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})

it('aborts the signal before it cleans up', async () => {
  const order: string[] = []
  define(({signal}) => {
    signal.addEventListener('abort', () => order.push('abort'))
    return () => order.push('cleanup')
  })
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => studio.panes.close('test-pane'))
  expect(order).toEqual(['abort', 'cleanup'])
})

it('shows the title it is given, without mounting again', async () => {
  const mount = jest.fn()
  define(mount)
  await settle(() => studio.panes.open('test-pane'))
  await settle(() => (studio.panes.list()[0].title = 'scene.glb'))
  expect(container.textContent).toContain('scene.glb')
  await settle(() => (studio.panes.list()[0].title = ''))
  expect(container.textContent).toContain('test-pane')
  expect(mount).toHaveBeenCalledTimes(1)
})

it('focuses the pane when it is opened again', async () => {
  define(({node}) => void node.append(document.createElement('input')))
  await settle(() => studio.panes.open('test-pane'))
  const content = container.querySelector(
    '[data-testid="backstage-pane-content-test-pane #1"]',
  )!
  await settle(() => studio.panes.open('test-pane'))
  expect(document.activeElement).toBe(content)

  const input = content.querySelector('input')!
  input.focus()
  await settle(() => studio.panes.open('test-pane'))
  expect(document.activeElement).toBe(input)
})

it("puts a page-styled pane in the page's DOM, shown through a slot", async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const inShadow = createRoot(host.attachShadow({mode: 'open'}))
  await act(async () => inShadow.render(h(StudioStandIn)))
  studio.extend(
    {
      id: 'test-extension',
      panes: [
        {
          class: 'test-pane',
          styles: 'page',
          mount: ({node}) => void node.append(marker('page')),
        },
      ],
    },
    {reconfigure: true},
  )
  await settle(() => studio.panes.open('test-pane'))
  const node = host.querySelector('div')!
  expect(node.textContent).toBe('page')
  expect(host.shadowRoot!.contains(node.assignedSlot)).toBe(true)

  await settle(() => studio.panes.close('test-pane'))
  expect(host.childElementCount).toBe(0)
  act(() => inShadow.unmount())
  host.remove()
})
