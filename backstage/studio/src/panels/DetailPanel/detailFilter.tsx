import React from 'react'
import {createPaneFilter} from '@unseenco/backstage/studio/panels/paneFilter'

const filter = createPaneFilter({
  label: 'Filter properties',
  testid: 'detail-search',
})

import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'

/** Whether a prop, or anything under it, is named like the query. */
export function propSubtreeMatches(
  query: string,
  key: string,
  config: PropTypeConfig,
): boolean {
  if (matchesOutlineQuery(query, config.label ?? key)) return true
  if (config.type !== 'compound') return false
  if (config.groups?.some((g) => matchesOutlineQuery(query, g.label))) {
    return true
  }
  return Object.entries(config.props).some(([k, c]) =>
    propSubtreeMatches(query, k, c),
  )
}

/** For prop rows shown outside the details pane, which its filter isn't for. */
const DetailFilterIgnored = React.createContext(false)
export const IgnoreDetailFilter = DetailFilterIgnored.Provider

export function useDetailFilterQuery(): string {
  const query = filter.useQuery()
  return React.useContext(DetailFilterIgnored) ? '' : query
}

export const getDetailFilterQuery = filter.getQuery
export const clearDetailFilter = () => filter.setQuery('')

export const DetailFilterField = filter.Field
