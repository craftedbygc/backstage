import {createContext} from 'react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {Atom} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {collapsedMap} from './collapsedMap'

/** Whole-list actions for the details pane. */
export const DetailListContext = createContext<{
  setAllCollapsed: (collapsed: boolean) => void
} | null>(null)

/**
 * Collapses or expands every compound prop under `pointer` (not `pointer`
 * itself), including ones that aren't mounted because an ancestor is collapsed.
 */
export function setAllCompoundsCollapsed(
  pointer: Pointer<$FixMe>,
  config: PropTypeConfig,
  collapsed: boolean,
) {
  if (config.type !== 'compound') return
  for (const [key, subConfig] of Object.entries(config.props)) {
    if (subConfig.type !== 'compound') continue
    const subPointer = pointer[key] as Pointer<$FixMe>
    const existing = collapsedMap.get(subPointer)
    if (existing) existing.set(collapsed)
    else collapsedMap.set(subPointer, new Atom(collapsed))
    setAllCompoundsCollapsed(subPointer, subConfig, collapsed)
  }
}
