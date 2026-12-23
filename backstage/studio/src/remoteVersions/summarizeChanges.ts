import type {VersionSummary} from '@unseenco/backstage-shared/versionsProtocol'
import type {ChangedProp} from './changedProps'
import {sheetDisplayName} from '@unseenco/backstage-shared/utils/sharedObjects'

/**
 * What the Save version popover says changed: counts `props` and names the
 * sheets they're in.
 */
export function summarizeChangedProps(props: ChangedProp[]): VersionSummary {
  return {
    changed: props.length,
    sheets: [...new Set(props.map((p) => sheetDisplayName(p.sheetId)))].sort(),
  }
}
