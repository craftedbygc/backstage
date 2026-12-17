import {
  resolveOutlineCollapsed,
  setUserOutlineCollapsed,
} from './outlineNamespaces'

describe('resolveOutlineCollapsed', () => {
  it('applies defaultCollapsed only when there is no user state', () => {
    expect(resolveOutlineCollapsed(undefined, {defaultCollapsed: true})).toBe(
      true,
    )
    expect(resolveOutlineCollapsed(false, {defaultCollapsed: true})).toBe(false)
    expect(resolveOutlineCollapsed(true, {defaultCollapsed: false})).toBe(true)
  })

  it('prefers explicit collapsed over defaultCollapsed', () => {
    expect(
      resolveOutlineCollapsed(undefined, {
        collapsed: false,
        defaultCollapsed: true,
      }),
    ).toBe(false)
  })

  it('falls back to expanded', () => {
    expect(resolveOutlineCollapsed(undefined, undefined)).toBe(false)
  })
})

describe('setUserOutlineCollapsed', () => {
  it('keeps an explicit false so an expanded default-collapsed item stays open', () => {
    const items: Record<string, boolean> = {}
    setUserOutlineCollapsed(items, 'a', true)
    setUserOutlineCollapsed(items, 'a', false)
    expect(items).toEqual({a: false})
    expect(resolveOutlineCollapsed(items['a'], {defaultCollapsed: true})).toBe(
      false,
    )
  })
})
