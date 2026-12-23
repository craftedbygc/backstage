import type {Pointer} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type {CollapsedProps} from './collapsedMap'

/**
 * Collapses or expands every compound prop and prop group under `pointer` (not
 * `pointer` itself), including ones that aren't mounted because an ancestor is collapsed.
 */
export function setAllCompoundsCollapsed(
  pointer: Pointer<$FixMe>,
  config: PropTypeConfig,
  collapsed: boolean,
  store: CollapsedProps,
) {
  if (config.type !== 'compound') return
  for (const group of config.groups ?? []) {
    store.ofGroup(pointer, group).set(collapsed)
  }
  for (const [key, subConfig] of Object.entries(config.props)) {
    if (subConfig.type !== 'compound') continue
    const subPointer = pointer[key] as Pointer<$FixMe>
    store.ofCompound(subPointer, collapsed).set(collapsed)
    setAllCompoundsCollapsed(subPointer, subConfig, collapsed, store)
  }
}
