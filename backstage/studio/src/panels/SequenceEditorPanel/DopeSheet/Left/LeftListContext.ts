import {createContext} from 'react'

/** Whole-list actions for the sequencer's left column. */
export type LeftListActions = {
  /** Collapses or expands every collapsible row in the list. */
  setAllCollapsed: (collapsed: boolean) => void
}

export const LeftListContext = createContext<LeftListActions | null>(null)
