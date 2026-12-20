/*
 * @jest-environment jsdom
 */
import React from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {act} from 'react'
import {SegmentedControl} from './SegmentedControl'
import type {SegmentedControlProps, SegmentedOption} from './SegmentedControl'

// Old Prettier can't parse instantiation expressions (`SegmentedControl<'a'>`).
const ABCControl = SegmentedControl as (
  props: SegmentedControlProps<'a' | 'b' | 'c'>,
) => React.ReactElement

const h = React.createElement

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const options: SegmentedOption<'a' | 'b' | 'c'>[] = [
  {value: 'a', label: 'Alpha'},
  {value: 'b', label: 'Beta'},
  {value: 'c', label: 'Gamma', disabled: true},
]

function render(
  value: 'a' | 'b' | 'c',
  onChange: (v: 'a' | 'b' | 'c') => void,
  opts = options,
) {
  act(() => {
    root.render(h(ABCControl, {value, onChange, options: opts}))
  })
}

const buttons = () => Array.from(container.querySelectorAll('button'))
const click = (el: Element) =>
  act(() => {
    el.dispatchEvent(new MouseEvent('click', {bubbles: true}))
  })

describe('SegmentedControl', () => {
  it('renders every option and marks the selected one', () => {
    render('a', () => {})
    expect(buttons().map((b) => b.textContent)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
    ])
    expect(buttons().map((b) => b.hasAttribute('data-pressed'))).toEqual([
      true,
      false,
      false,
    ])
  })

  it('calls onChange with the clicked option', () => {
    const onChange = jest.fn()
    render('a', onChange)
    click(buttons()[1])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('keeps one option selected when the selected one is clicked', () => {
    const onChange = jest.fn()
    render('a', onChange)
    click(buttons()[0])
    expect(onChange).not.toHaveBeenCalled()
    expect(buttons()[0].hasAttribute('data-pressed')).toBe(true)
  })

  it('cannot choose a disabled option', () => {
    const onChange = jest.fn()
    render('a', onChange)
    click(buttons()[2])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('with allowEmpty, shows no selection until an option is pressed', () => {
    const onChange = jest.fn()
    act(() => {
      root.render(
        h(ABCControl, {value: null, allowEmpty: true, onChange, options}),
      )
    })
    expect(buttons().some((b) => b.hasAttribute('data-pressed'))).toBe(false)
    click(buttons()[1])
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('gives an icon-only option an aria-label and no text', () => {
    render('a', () => {}, [
      {
        value: 'a',
        label: 'Grid view',
        iconOnly: true,
        icon: h('svg', {'data-testid': 'icon'}),
      },
      {value: 'b', label: 'List view', iconOnly: true, icon: h('svg')},
    ])
    const [first] = buttons()
    expect(first.getAttribute('aria-label')).toBe('Grid view')
    expect(first.textContent).toBe('')
    expect(first.querySelector('svg')).not.toBeNull()
  })
})
