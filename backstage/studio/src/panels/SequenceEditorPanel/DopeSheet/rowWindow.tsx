import type {Prism} from '@unseenco/backstage/dataverse'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import React, {createContext, useContext} from 'react'

/**
 * Virtualisation for the sequencer's rows.
 *
 * The left and right dope-sheet rows are nested lists in normal flow. A row whose
 * whole subtree (`top` to `top + heightIncludingChildren`, in the vertical scroll
 * container's coordinates) lies outside the scrolled view plus an overscan is
 * replaced by an empty `li` of the same height, so the rows below it keep their
 * place and the hierarchy guides still draw. A row whose subtree reaches into
 * the view renders as before, and its children are culled the same way.
 *
 * The window is snapped to `CHUNK_PX`, so scrolling only re-renders when it
 * crosses a chunk edge, and then only the rows that come into or leave view.
 */

const CHUNK_PX = 200
const OVERSCAN_PX = 600

export type SequencerRowWindow = {start: number; end: number}

export type SequencerRowViewport = {scrollTop: number; height: number}

export class SequencerRowWindowState {
  readonly viewport: Atom<SequencerRowViewport>
  /** `null` while the viewport's height is unknown: then every row renders. */
  readonly window: Prism<SequencerRowWindow | null>

  constructor(height: number) {
    this.viewport = new Atom<SequencerRowViewport>({scrollTop: 0, height})
    const viewportP = this.viewport.pointer
    this.window = prism(() => {
      const height = val(viewportP.height)
      if (!(height > 0)) return null
      const scrollTop = val(viewportP.scrollTop)
      const start = Math.floor((scrollTop - OVERSCAN_PX) / CHUNK_PX) * CHUNK_PX
      const end =
        Math.ceil((scrollTop + height + OVERSCAN_PX) / CHUNK_PX) * CHUNK_PX
      return prism.memo('window', () => ({start, end}), [start, end])
    })
  }

  setScrollTop(scrollTop: number) {
    const current = this.viewport.get()
    if (current.scrollTop === scrollTop) return
    this.viewport.set({...current, scrollTop})
  }

  setHeight(height: number) {
    const current = this.viewport.get()
    if (current.height === height) return
    this.viewport.set({...current, height})
  }
}

const RowWindowContext = createContext<SequencerRowWindowState | null>(null)

export const SequencerRowWindowProvider = RowWindowContext.Provider

/**
 * Whether a row spanning `top` to `top + height` (scroll container coordinates)
 * is in the rendered window. Re-renders only when that answer flips.
 */
export function useIsRowInWindow(top: number, height: number): boolean {
  const state = useContext(RowWindowContext)
  return usePrism(() => {
    if (!state) return true
    const w = val(state.window)
    if (!w) return true
    return top < w.end && top + height > w.start
  }, [state, top, height])
}

type CullableLeaf = {top: number; heightIncludingChildren: number}

const CulledRow: React.FC<{
  leaf: CullableLeaf
  render: () => React.ReactElement | null
}> = ({leaf, render}) => {
  const inWindow = useIsRowInWindow(leaf.top, leaf.heightIncludingChildren)
  if (inWindow) return render()
  // A row that takes no space (collapsed, or not rendered) renders nothing, as
  // it did before virtualisation.
  if (!(leaf.heightIncludingChildren > 0)) return null
  return (
    <li
      aria-hidden
      data-sequencer-row-placeholder=""
      style={{
        height: leaf.heightIncludingChildren + 'px',
        margin: 0,
        padding: 0,
        listStyle: 'none',
      }}
    />
  )
}

/**
 * Renders a dope-sheet row only when its subtree reaches into the scrolled view
 * (see the top of this file). `render` runs only then, so an out-of-view row
 * mounts none of its hooks.
 */
export function virtualRow(
  key: string,
  leaf: CullableLeaf,
  render: () => React.ReactElement | null,
): React.ReactElement {
  return <CulledRow key={key} leaf={leaf} render={render} />
}
