import React from 'react'
import type {ToolConfigFlyoutMenu} from '@unseenco/backstage/studio/BackstageStudio'
import {renderableLabel} from './ExtensionFlyoutMenu'

const config = (
  label: ToolConfigFlyoutMenu['label'],
  title?: string,
): ToolConfigFlyoutMenu => ({type: 'Flyout', label, title, items: []})

/** What `React.createElement` returns in React 18 and earlier. */
const elementFromReact18 = {
  $$typeof: Symbol.for('react.element'),
  type: 'b',
  key: null,
  ref: null,
  props: {children: 'Scene'},
  _owner: null,
} as unknown as React.ReactElement

describe('renderableLabel', () => {
  it('keeps strings and elements made by Studio', () => {
    const element = React.createElement('b', null, 'Scene')
    expect(renderableLabel(config('Scene'))).toBe('Scene')
    expect(renderableLabel(config(element))).toBe(element)
  })

  it("falls back to the title for another React's elements, and warns once", () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(renderableLabel(config(elementFromReact18, 'Scenes'))).toBe(
        'Scenes',
      )
      expect(renderableLabel(config(elementFromReact18))).toBe('…')
      expect(warn).toHaveBeenCalledTimes(1)
    } finally {
      warn.mockRestore()
    }
  })
})
