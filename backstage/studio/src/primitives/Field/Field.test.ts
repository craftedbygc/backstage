/*
 * @jest-environment jsdom
 */
import React from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {act} from 'react-dom/test-utils'
import {SearchInput, TextInput} from './Field'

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

describe('TextInput', () => {
  it('forwards its ref to the input', () => {
    const ref = React.createRef<HTMLInputElement>()
    act(() => {
      root.render(h(TextInput, {ref, defaultValue: 'x'}))
    })
    expect(ref.current).toBe(container.querySelector('input'))
    expect(ref.current?.value).toBe('x')
  })

  it('sets aria-disabled on the wrapper when disabled', () => {
    act(() => {
      root.render(h(TextInput, {disabled: true}))
    })
    const input = container.querySelector('input')!
    expect(input.disabled).toBe(true)
    expect(input.parentElement!.getAttribute('aria-disabled')).toBe('true')
  })

  it('sets data-error on the wrapper on error', () => {
    act(() => {
      root.render(h(TextInput, {error: true}))
    })
    expect(
      container
        .querySelector('input')!
        .parentElement!.hasAttribute('data-error'),
    ).toBe(true)
  })

  it('has neither attribute by default', () => {
    act(() => {
      root.render(h(TextInput, {}))
    })
    const wrapper = container.querySelector('input')!.parentElement!
    expect(wrapper.hasAttribute('aria-disabled')).toBe(false)
    expect(wrapper.hasAttribute('data-error')).toBe(false)
  })
})

describe('SearchInput', () => {
  it('calls onClear from the clear button', () => {
    const onClear = jest.fn()
    act(() => {
      root.render(h(SearchInput, {value: 'abc', onChange: () => {}, onClear}))
    })
    const clear = container.querySelector('button[aria-label="Clear search"]')!
    act(() => {
      clear.dispatchEvent(new MouseEvent('click', {bubbles: true}))
    })
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('hides the clear button when the value is empty', () => {
    act(() => {
      root.render(
        h(SearchInput, {value: '', onChange: () => {}, onClear: () => {}}),
      )
    })
    expect(container.querySelector('button')).toBeNull()
  })
})
