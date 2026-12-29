type Tab = {left: number; width: number}

/**
 * Where a dragged tab goes among the others: past each one whose middle its
 * own middle has crossed. `left` is where it's dragged to, `index` its place.
 */
export function tabSlot(
  tabs: Tab[],
  index: number,
  left: number,
): {side: 'before' | 'after'; index: number} | undefined {
  const middle = (tab: Tab) => tab.left + tab.width / 2
  const dragged = middle({...tabs[index], left})
  const before = tabs.findIndex((tab, i) => i < index && dragged < middle(tab))
  if (before !== -1) return {side: 'before', index: before}
  for (let i = tabs.length - 1; i > index; i--) {
    if (dragged > middle(tabs[i])) return {side: 'after', index: i}
  }
  return undefined
}
