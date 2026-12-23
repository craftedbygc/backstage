import {createContext} from 'react'
import type {SequenceEditorTree_AllRowTypes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'

export type LeftListRow = SequenceEditorTree_AllRowTypes

/** Whole-list actions for the sequencer's left column. */
type LeftListActions = {
  /** Collapses or expands every collapsible row under `row`. */
  setAllCollapsed: (collapsed: boolean, row: LeftListRow) => void
}

export const LeftListContext = createContext<LeftListActions | null>(null)

/** Set around the rows of what an unfolded clip plays, on another sheet. */
export const InUnfoldedClipContext = createContext(false)
