/*
 * @jest-environment jsdom
 */
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import {getProject} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {TooltipProvider} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {contextActor} from '@unseenco/backstage/studio/uiComponents/chordial/contextActor'
import {val} from '@unseenco/backstage/dataverse'
import PropRow from './PropRow'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const container = document.createElement('div')
document.body.append(container)
const root = createRoot(container)
const show = (pointer: any) =>
  act(async () =>
    root.render(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(PropRow, {pointer}),
      ),
    ),
  )

let box: any
beforeAll(() => studio.initialize({usePersistentStorage: false}))
beforeAll(async () => {
  const project = getProject('PropRow test')
  await project.ready
  box = project.sheet('S').object('Box', {
    // Only booleans: other inputs need an ES module that Jest doesn't map.
    flags: {first: true, second: false},
    visible: true,
  })
})
afterAll(() => act(() => root.unmount()))

it('shows one prop, a compound, or the whole object', async () => {
  await show(box.props.visible)
  expect(container.textContent).toContain('visible')
  expect(container.textContent).not.toContain('flags')
  await show(box.props.flags)
  expect(container.textContent).toContain('flags')
  await show(box.props)
  expect(container.textContent).toContain('visible')
  expect(container.textContent).toContain('flags')
  // The details pane's own heading and filter.
  expect(container.querySelector('input[type=search]')).toBeNull()
})

it('opens its own menu, since Studio’s root may not see the event', async () => {
  await show(box.props.visible)
  const chip = container.querySelector('[data-detail-prop-chip]')!
  const event = new MouseEvent('contextmenu', {bubbles: true, cancelable: true})
  await act(async () => void chip.dispatchEvent(event))
  expect(event.defaultPrevented).toBe(true)
  expect(val(contextActor.pointer)?.element).toBeDefined()
})

it('explains a pointer that isn’t to a prop', () => {
  const node = document.createElement('div')
  expect(() => studio.ui.renderProp({} as any, node)).toThrow(/needs a pointer/)
  expect(() => studio.ui.renderProp(box.props.nope, node)).toThrow(
    /no prop at \["nope"\]/,
  )
})
