import {
  compareOutlineEntries,
  minOutlineOrder,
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

describe('resolveOutlineCollapsed global default', () => {
  it('applies only when nothing else is set', () => {
    expect(resolveOutlineCollapsed(undefined, undefined, true)).toBe(true)
    expect(resolveOutlineCollapsed(undefined, {}, true)).toBe(true)
  })

  it('is overridden by user, collapsed and defaultCollapsed', () => {
    expect(resolveOutlineCollapsed(false, undefined, true)).toBe(false)
    expect(resolveOutlineCollapsed(undefined, {collapsed: false}, true)).toBe(
      false,
    )
    expect(
      resolveOutlineCollapsed(undefined, {defaultCollapsed: false}, true),
    ).toBe(false)
  })
})

describe('compareOutlineEntries', () => {
  const sort = (items: Array<{label: string; order?: number}>) =>
    [...items].sort(compareOutlineEntries).map((i) => i.label)

  it('sorts alphabetically, case-insensitive and natural', () => {
    expect(
      sort([{label: 'Box 10'}, {label: 'box 2'}, {label: 'Apple'}]),
    ).toEqual(['Apple', 'box 2', 'Box 10'])
  })

  it('puts prioritised items first, lower numbers first', () => {
    expect(
      sort([
        {label: 'A'},
        {label: 'Z', order: 2},
        {label: 'M', order: -1},
        {label: 'B', order: 2},
      ]),
    ).toEqual(['M', 'B', 'Z', 'A'])
  })

  it('ignores NaN order', () => {
    expect(sort([{label: 'b', order: NaN}, {label: 'a'}])).toEqual(['a', 'b'])
  })
})

describe('minOutlineOrder', () => {
  it('returns the lowest defined order', () => {
    expect(minOutlineOrder(undefined, 3, 1, undefined)).toBe(1)
    expect(minOutlineOrder(undefined)).toBeUndefined()
  })
})
