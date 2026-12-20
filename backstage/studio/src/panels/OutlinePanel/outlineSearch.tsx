import React from 'react'
import {val} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {SearchInput} from '@unseenco/backstage/studio/primitives/Field/Field'
import {fuzzyMatch, splitByMatchIndices} from './outlineSearchMatcher'
import styles from './OutlinePanel.module.css'

/** Reactive read for use inside prisms. */
export function getOutlineSearchQuery(): string {
  return val(getStudio().atomP.ahistoric.outlineSearchQuery)?.trim() ?? ''
}

export function useOutlineSearchQuery(): string {
  return useVal(getStudio().atomP.ahistoric.outlineSearchQuery)?.trim() ?? ''
}

export function setOutlineSearchQuery(query: string): void {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setOutlineSearchQuery(query)
  })
}

/** Renders `text` with the characters matched by `query` highlighted. */
export const HighlightedText: React.FC<{text: string; query: string}> = ({
  text,
  query,
}) => {
  const match = query ? fuzzyMatch(query, text) : null
  if (!match || match.indices.length === 0) return <>{text}</>
  return (
    <>
      {splitByMatchIndices(text, match.indices).map((seg, i) =>
        seg.matched ? (
          <span key={i} className={styles.mark}>
            {seg.text}
          </span>
        ) : (
          seg.text
        ),
      )}
    </>
  )
}

/** The mounted filter field, for the "/" shortcut. */
let searchInput: HTMLInputElement | null = null

/**
 * Focuses the outline's filter field and selects its text. Returns false when
 * there's no visible field (the outline is closed or Studio is hidden).
 */
export function focusOutlineSearch(): boolean {
  const input = searchInput
  if (!input || !input.isConnected || input.getClientRects().length === 0) {
    return false
  }
  input.focus()
  input.select()
  return true
}

export const OutlineSearchField: React.FC<{}> = () => {
  const raw = useVal(getStudio().atomP.ahistoric.outlineSearchQuery) ?? ''
  return (
    <SearchInput
      ref={(node) => {
        searchInput = node
        return () => {
          if (searchInput === node) searchInput = null
        }
      }}
      shortcut="/"
      wrapperClassName={styles.search}
      data-testid="outline-search"
      placeholder="Filter objects"
      aria-label="Filter objects"
      value={raw}
      spellCheck={false}
      onChange={(e) => setOutlineSearchQuery(e.target.value)}
      onClear={() => setOutlineSearchQuery('')}
      onKeyDown={(e) => {
        // keep keys away from Studio's shortcuts
        e.stopPropagation()
        if (e.key === 'Escape') {
          // A first Escape clears the query, the next leaves the field.
          if (e.currentTarget.value) setOutlineSearchQuery('')
          else e.currentTarget.blur()
        }
      }}
    />
  )
}
