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

export const useDetailFilterQuery = filter.useQuery
export const DetailFilterField = filter.Field
