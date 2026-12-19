export type BasedOn =
  | {kind: 'same'; revision: string}
  | {kind: 'behind'; revision: string; revisionsBehind: number}
  | {kind: 'older'; revision: string}
  | {kind: 'unknown'}

/**
 * How a version's `baseRevision` relates to the local project's revision
 * history (newest first): same as local, N revisions behind, or not found
 * (the version came from an older build).
 */
export function basedOn(
  baseRevision: string | undefined,
  localRevisionHistory: readonly string[],
): BasedOn {
  if (!baseRevision) return {kind: 'unknown'}
  const index = localRevisionHistory.indexOf(baseRevision)
  if (index === -1) return {kind: 'older', revision: baseRevision}
  if (index === 0) return {kind: 'same', revision: baseRevision}
  return {kind: 'behind', revision: baseRevision, revisionsBehind: index}
}

/** `r_ab12cd34`-style revisions shortened to their first 8 characters. */
export function shortRevision(revision: string): string {
  return revision.slice(0, 8)
}
