export type AiToolErrorCode =
  | 'UNKNOWN_TOOL'
  | 'INVALID_ARGS'
  | 'NOT_AVAILABLE'
  | 'PROJECT_NOT_FOUND'
  | 'SHEET_NOT_FOUND'
  | 'OBJECT_NOT_FOUND'
  | 'PROP_NOT_FOUND'
  | 'INVALID_VALUE'
  | 'OUT_OF_RANGE'
  | 'NOT_ANIMATED'
  | 'PROP_IS_ANIMATED'
  | 'NOT_SEQUENCABLE'
  | 'KEYFRAME_NOT_FOUND'
  | 'CLIP_NOT_FOUND'
  | 'UNSUPPORTED'
  | 'PAGE_NOT_VISIBLE'
  | 'NO_CANVAS'
  | 'CAPTURE_FAILED'
  | 'INTERNAL'

/** A structured error Claude can correct its call from. */
export type AiToolErrorJson = {
  code: AiToolErrorCode
  message: string
  /** Dotted path of the argument at fault, e.g. "keyframes.1.value". */
  path?: string
  hint?: string
}

export class AiToolError extends Error {
  constructor(
    readonly code: AiToolErrorCode,
    message: string,
    readonly opts: {path?: string; hint?: string} = {},
  ) {
    super(message)
  }

  toJSON(): AiToolErrorJson {
    const json: AiToolErrorJson = {code: this.code, message: this.message}
    if (this.opts.path !== undefined) json.path = this.opts.path
    if (this.opts.hint !== undefined) json.hint = this.opts.hint
    return json
  }
}

/** Levenshtein distance, for "did you mean" hints. */
function editDistance(a: string, b: string): number {
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diag = tmp
    }
  }
  return prev[b.length]
}

/**
 * Suggests the closest names to `wanted`, compared case-insensitively.
 * Returns a hint string or undefined.
 */
export function didYouMean(
  wanted: string,
  candidates: string[],
): string | undefined {
  if (candidates.length === 0) return undefined
  const w = wanted.toLowerCase()
  const scored = candidates
    .map((c) => {
      const l = c.toLowerCase()
      let score = editDistance(w, l)
      if (l.includes(w) || w.includes(l)) score = Math.min(score, 1)
      return {c, score}
    })
    .filter(({c, score}) => score <= Math.max(2, Math.floor(c.length / 2)))
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
  if (scored.length > 0) {
    return `Did you mean ${scored
      .map((s) => JSON.stringify(s.c))
      .join(' or ')}?`
  }
  const listed = candidates.slice(0, 12).map((c) => JSON.stringify(c))
  return `Known: ${listed.join(', ')}${candidates.length > 12 ? ', …' : ''}`
}
