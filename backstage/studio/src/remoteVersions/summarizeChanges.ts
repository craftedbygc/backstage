import type {VersionSummary} from '@unseenco/backstage-shared/versionsProtocol'

type StateLike = {sheetsById: Record<string, unknown>}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** Leaf values that differ between `a` and `b` (added and removed count too). */
function countLeafChanges(a: unknown, b: unknown): number {
  if (isObject(a) && isObject(b)) {
    let n = 0
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      n += countLeafChanges(a[k], b[k])
    return n
  }
  // An object on one side only: its leaves, plus the value it replaced.
  if (isObject(a)) return countLeafChanges(a, {}) + (b === undefined ? 0 : 1)
  if (isObject(b)) return countLeafChanges({}, b) + (a === undefined ? 0 : 1)
  if (a === undefined && b === undefined) return 0
  return JSON.stringify(a) === JSON.stringify(b) ? 0 : 1
}

/**
 * What the Save version popover says changed: values that differ from the
 * build's state, and the sheets they're in. A rough count until the merge
 * engine's diff (which knows props from keyframes) replaces it.
 */
export function summarizeChanges(
  base: StateLike | undefined,
  state: StateLike,
): VersionSummary {
  const baseSheets = base?.sheetsById ?? {}
  let changed = 0
  const sheets: string[] = []
  for (const sheetId of new Set([
    ...Object.keys(baseSheets),
    ...Object.keys(state.sheetsById),
  ])) {
    const n = countLeafChanges(baseSheets[sheetId], state.sheetsById[sheetId])
    if (n > 0) {
      changed += n
      sheets.push(sheetId)
    }
  }
  return {changed, sheets: sheets.sort()}
}
