import stableValueHash from './stableJsonStringify'

type StateWithContent = {sheetsById: unknown; revisionHistory: string[]}

/** Content hashes of a project's saved states, by revision id. */
export type ContentHashByRevision = Record<string, string>

/** 53-bit string hash (cyrb53). Detects changes; not cryptographic. */
function hashString(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * Hash of a project state's content: its sheets, without the revision history.
 * Whitespace and key order in the file don't change it.
 */
export function projectStateContentHash(state: {sheetsById: unknown}): string {
  return hashString(stableValueHash(state.sheetsById))
}

/**
 * Remembers what `state` contained at its latest revision, and forgets
 * revisions that `history` no longer has.
 */
export function rememberStateContent(
  hashes: ContentHashByRevision | undefined,
  state: StateWithContent,
  history: string[] = state.revisionHistory,
): ContentHashByRevision {
  const next: ContentHashByRevision = {}
  for (const revision of history) {
    const hash = hashes?.[revision]
    if (hash !== undefined) next[revision] = hash
  }
  const head = state.revisionHistory[0]
  if (head !== undefined) next[head] = projectStateContentHash(state)
  return next
}
