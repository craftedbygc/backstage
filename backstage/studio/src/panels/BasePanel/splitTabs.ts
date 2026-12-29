/** Names are shortened down to this before tabs move into the menu. */
const minTabWidth = 96
const gap = 2
/** The "+3" button and its gap. */
const menuWidth = 48

/**
 * Which tabs of the side column show, and which go in its menu. The active one
 * always shows, in the last place if it doesn't fit in its own.
 *
 * @param width - The space for tabs and the menu's button.
 */
export function splitTabs<Id>(
  ids: Id[],
  activeId: Id,
  width: number,
): {shown: Id[]; inMenu: Id[]} {
  const fitting = (space: number) =>
    Math.max(Math.floor((space + gap) / (minTabWidth + gap)), 1)
  if (ids.length <= fitting(width)) return {shown: ids, inMenu: []}

  const count = fitting(width - menuWidth)
  let shown = ids.slice(0, count)
  if (!shown.includes(activeId)) shown = [...shown.slice(0, -1), activeId]
  return {shown, inMenu: ids.filter((id) => !shown.includes(id))}
}
