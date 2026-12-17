export type FuzzyMatch = {
  /** Higher is better. */
  score: number
  /** Indices in `text` of the matched characters, ascending. */
  indices: number[]
}

const isBoundary = (text: string, i: number): boolean => {
  if (i === 0) return true
  const prev = text[i - 1]
  return prev === '/' || prev === ' ' || prev === '_' || prev === '-'
}

/**
 * Tiny case-insensitive subsequence matcher. Every non-whitespace character of
 * `query` must appear in `text` in order. Returns `null` when it doesn't match.
 * Consecutive runs and word-boundary hits score higher. An empty query matches
 * everything.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.toLowerCase().replace(/\s+/g, '')
  if (q.length === 0) return {score: 0, indices: []}
  const t = text.toLowerCase()

  const indices: number[] = []
  let score = 0
  let ti = 0
  let prev = -2
  for (let qi = 0; qi < q.length; qi++) {
    const found = t.indexOf(q[qi], ti)
    if (found === -1) return null
    indices.push(found)
    score += 1
    if (found === prev + 1) score += 3
    if (isBoundary(t, found)) score += 2
    prev = found
    ti = found + 1
  }
  // Prefer tighter matches in shorter strings.
  score -= (indices[indices.length - 1] - indices[0]) * 0.1
  return {score, indices}
}

export function matchesOutlineQuery(query: string, text: string): boolean {
  return fuzzyMatch(query, text) !== null
}

/** Splits `text` into alternating plain / matched segments for highlighting. */
export function splitByMatchIndices(
  text: string,
  indices: number[],
): Array<{text: string; matched: boolean}> {
  const set = new Set(indices)
  const out: Array<{text: string; matched: boolean}> = []
  for (let i = 0; i < text.length; i++) {
    const matched = set.has(i)
    const last = out[out.length - 1]
    if (last && last.matched === matched) last.text += text[i]
    else out.push({text: text[i], matched})
  }
  return out
}
