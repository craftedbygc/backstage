/** Where the props of the selected objects are in Details, to bring one into view. */
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import {createContext, useCallback, useContext} from 'react'
import rowStyles from './DeterminePropEditorForDetail/detailRows.module.css'
import styles from './DetailPanel.module.css'

/** With several objects selected, Details lists this many. */
export const MAX_SECTIONS = 20

/**
 * True for the rows of the object that is selected. The same props can also
 * have rows in "Shared props", under an object that shows them (`showPropsOf`)
 * and in extension panes.
 */
export const IsOwnRowsContext = createContext(false)

const rowElements = new Map<Pointer<{}>, HTMLElement>()

/** For the element that shows a prop, so that Details can scroll to it. */
export function useShownPropRef(
  pointerToProp: Pointer<$IntentionalAny>,
): React.RefCallback<HTMLElement> {
  const isOwnRow = useContext(IsOwnRowsContext)
  return useCallback(
    (el: HTMLElement | null) => {
      if (!el || !isOwnRow) return
      rowElements.set(pointerToProp, el)
      return () => {
        // The prop can already have another row: a vector's when it's opened
        if (rowElements.get(pointerToProp) === el) {
          rowElements.delete(pointerToProp)
        }
      }
    },
    [pointerToProp, isOwnRow],
  )
}

const sectionOpeners = new Set<(obj: SheetObject) => void>()

export const openSection = (obj: SheetObject) =>
  sectionOpeners.forEach((open) => open(obj))

/** `open` gets the object whose section must be open. Returns an unsubscriber. */
export function onSectionNeeded(open: (obj: SheetObject) => void) {
  sectionOpeners.add(open)
  return () => void sectionOpeners.delete(open)
}

/** Enough for a large object to render; the pane can also be closed. */
const MAX_FRAMES = 30
let currentScroll = 0

/** Scrolls to the prop's row once it's there, if it's out of view. */
export function scrollToProp(pointer: Pointer<{}>) {
  const id = ++currentScroll
  let frames = 0
  const onFrame = () => {
    if (id !== currentScroll) return
    const el = rowElements.get(pointer)
    if (el) scrollToRow(el)
    else if (++frames < MAX_FRAMES) requestAnimationFrame(onFrame)
  }
  // Not at once, as the row can be there before what's above it has opened
  requestAnimationFrame(onFrame)
}

function scrollToRow(el: HTMLElement) {
  const viewport = el.closest<HTMLElement>(`.${styles.body}`)
  if (!viewport) return
  const row = el.getBoundingClientRect()
  const view = viewport.getBoundingClientRect()
  // The head, the filter and the section's title stay on top of the rows
  const filter = viewport.querySelector(`.${rowStyles.filter}`)
  const bar = el.closest(`.${styles.sec}`)?.querySelector(`.${styles.secBar}`)
  const top =
    (filter?.getBoundingClientRect().bottom ?? view.top) +
    (bar?.getBoundingClientRect().height ?? 0)

  if (row.top >= top && row.bottom <= view.bottom) return
  const middle = (top + view.bottom) / 2
  viewport.scrollTop += toStudioPx((row.top + row.bottom) / 2 - middle)
}
