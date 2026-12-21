import React from 'react'
import {Atom, val} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import {registerFilterField} from '@unseenco/backstage/studio/shortcuts/filterFocus'
import {SearchInput} from '@unseenco/backstage/studio/primitives/Field/Field'

/**
 * A name filter for one pane (sequencer, details). The query is session-only
 * UI state, kept in a module atom so layout prisms can read it reactively.
 */
export function createPaneFilter(opts: {label: string; testid: string}) {
  const atom = new Atom<{query: string}>({query: ''})

  /** Trimmed query. Reactive when read inside a prism. */
  const getQuery = (): string => val(atom.pointer.query).trim()
  const useQuery = (): string => useVal(atom.pointer.query).trim()
  const setQuery = (query: string): void => atom.set({query})

  const Field: React.FC<{className?: string}> = ({className}) => {
    const raw = useVal(atom.pointer.query)
    return (
      <SearchInput
        ref={(node) => (node ? registerFilterField(node) : undefined)}
        wrapperClassName={className}
        data-testid={opts.testid}
        placeholder={opts.label}
        aria-label={opts.label}
        value={raw}
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
        onClear={() => setQuery('')}
        onKeyDown={(e) => {
          // keep keys away from Studio's shortcuts
          e.stopPropagation()
          if (e.key === 'Escape') {
            // A first Escape clears the query, the next leaves the field.
            if (e.currentTarget.value) setQuery('')
            else e.currentTarget.blur()
          }
        }}
      />
    )
  }

  return {getQuery, useQuery, setQuery, Field}
}
