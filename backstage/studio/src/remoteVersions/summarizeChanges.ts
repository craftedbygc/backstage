import type {VersionSummary} from '@unseenco/backstage-shared/versionsProtocol'
import {listChangedProps} from './changedProps'
import type {ChangedProp} from './changedProps'

type StateLike = {sheetsById: Record<string, unknown>}

/** Counts `props` and names the sheets they're in. */
export function summarizeChangedProps(props: ChangedProp[]): VersionSummary {
  return {
    changed: props.length,
    sheets: [...new Set(props.map((p) => p.sheetId))].sort(),
  }
}

/**
 * What the Save version popover says changed: props that differ from the
 * build's state (one per object, sequence variant and prop path; see
 * `listChangedProps`), and the sheets they're in.
 */
export function summarizeChanges(
  base: StateLike | undefined,
  state: StateLike,
): VersionSummary {
  return summarizeChangedProps(listChangedProps(base, state))
}
