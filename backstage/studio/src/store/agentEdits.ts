/**
 * Which props an agent set last. Each mark holds a hash of what the agent left
 * at a prop, so a mark counts only while the prop is still like that: a hand
 * edit, a revert or a loaded state that changes the prop drops it.
 *
 * Marks live in Studio's historic state, outside the projects' own states. So
 * they undo and redo with the edits, survive a reload, and are never in a saved
 * state file. Pure.
 */
import type {
  StudioHistoricState,
  StudioHistoricStateAgentEdit,
} from '@unseenco/backstage/studio/store/types'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  listChangedProps,
  tracksByProp,
} from '@unseenco/backstage/studio/remoteVersions/changedProps'
import type {
  ChangedProp,
  ChangeLocation,
} from '@unseenco/backstage/studio/remoteVersions/changedProps'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'

type Historic = StudioHistoricState
type Json = Record<string, unknown>
type Marks = Record<string, StudioHistoricStateAgentEdit>

const NO_MARKS: Marks = {}

const isRecord = (v: unknown): v is Json =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * A sheet's default sequence can be in `sequence` or in `sequencesById`, and
 * an edit can move it. Marks always use the second.
 */
function canonicalSheet(sheet: unknown): Json {
  if (!isRecord(sheet)) return {}
  if (sheet.sequence === undefined) return sheet
  const {sequence, ...rest} = sheet
  return {
    ...rest,
    sequencesById: {
      [DEFAULT_SEQUENCE_VARIANT]: sequence,
      ...(rest.sequencesById as Json),
    },
  }
}

const canonicalPath = (path: string) =>
  path.replace(/^sequence\./, `sequencesById.${DEFAULT_SEQUENCE_VARIANT}.`)

const sheetOf = (s: Historic, projectId: string, sheetId: string): unknown =>
  (s.coreByProject as Record<string, {sheetsById?: Json} | undefined>)[
    projectId
  ]?.sheetsById?.[sheetId]

const markKey = (
  projectId: string,
  c: Pick<ChangedProp, 'sheetId' | 'objectKey' | 'path'>,
) =>
  JSON.stringify([
    projectId,
    c.sheetId,
    c.objectKey ?? null,
    c.objectKey === undefined ? canonicalPath(c.path) : c.path,
  ])

const getIn = (root: unknown, path: string[]): unknown =>
  path.reduce<unknown>((v, k) => (isRecord(v) ? v[k] : undefined), root)

/** What the state has at each location, in a sheet from `canonicalSheet`. */
function valuesAt(sheet: Json, locations: ChangeLocation[]): unknown[] {
  return locations.map((loc) =>
    loc.type === 'value'
      ? getIn(sheet, loc.path)
      : loc.type === 'clip'
        ? getIn(sheet, [
            ...loc.sequencePath,
            'tracksByObject',
            loc.objectKey,
            'trackData',
            loc.trackId,
          ])
        : loc.type === 'created'
          ? getIn(sheet, ['createdObjects', loc.objectKey])
          : tracksByProp(
              getIn(sheet, [
                ...loc.sequencePath,
                'tracksByObject',
                loc.objectKey,
              ]),
            ).get(loc.propPath.join('.'))?.track,
  )
}

/** JSON with sorted keys: undo and storage can change the order of keys. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join()}]`
  if (isRecord(v)) {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`)
      .join()}}`
  }
  return JSON.stringify(v) ?? 'undefined'
}

/** A 53-bit string hash (cyrb53): whole tracks would double what's stored. */
function hash(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a =
    Math.imul(a ^ (a >>> 16), 2246822507) ^
    Math.imul(b ^ (b >>> 13), 3266489909)
  b =
    Math.imul(b ^ (b >>> 16), 2246822507) ^
    Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

const hashAt = (sheet: Json, locations: ChangeLocation[]) =>
  hash(stableJson(valuesAt(sheet, locations)))

function withMarks(s: Historic, marks: Marks): Historic {
  const {agentEdits, ...rest} = s
  if (Object.keys(marks).length === 0) return agentEdits ? rest : s
  return marks === agentEdits ? s : {...rest, agentEdits: marks}
}

/** The marks among `marks` that still hold in `s`. Same reference if all do. */
function holding(marks: Marks, s: Historic, prev?: Historic): Marks {
  const sheets = new Map<unknown, Json>()
  const kept = Object.entries(marks).filter(([, m]) => {
    const sheet = sheetOf(s, m.projectId, m.sheetId)
    if (prev && sheet === sheetOf(prev, m.projectId, m.sheetId)) return true
    let canonical = sheets.get(sheet)
    if (!canonical) sheets.set(sheet, (canonical = canonicalSheet(sheet)))
    return hashAt(canonical, m.locations) === m.hash
  })
  return kept.length === Object.keys(marks).length
    ? marks
    : Object.fromEntries(kept)
}

/**
 * `next` without the marks that no longer hold. `prev` is the state it was
 * made from: sheets that didn't change aren't checked again.
 */
export function pruneAgentEdits(prev: Historic, next: Historic): Historic {
  if (!next.agentEdits) return next
  return withMarks(next, holding(next.agentEdits, next, prev))
}

/** `next` with the marks of `sources` that hold in it, and no others. */
export function carryAgentEdits(
  next: Historic,
  ...sources: Historic[]
): Historic {
  const marks = sources.map((s) => holding(s.agentEdits ?? NO_MARKS, next))
  return withMarks(next, Object.assign({}, ...marks))
}

/**
 * `next` with a mark on each prop an agent changed from `prev`. A prop the
 * agent put back to what `own` (the person's state under the preview) has is
 * as it is there: marked if it's marked there.
 */
export function markAgentEdits(
  prev: Historic,
  next: Historic,
  own: Historic,
): Historic {
  const marks: Marks = {...prev.agentEdits}
  for (const projectId of Object.keys(next.coreByProject)) {
    const sheetsOf = (s: Historic) =>
      (s.coreByProject as Record<string, {sheetsById?: Json} | undefined>)[
        projectId
      ]?.sheetsById ?? {}
    const [from, to] = [sheetsOf(prev), sheetsOf(next)]
    if (from === to) continue
    for (const sheetId of new Set([...Object.keys(from), ...Object.keys(to)])) {
      if (from[sheetId] === to[sheetId]) continue
      const sheet = canonicalSheet(to[sheetId])
      const ownSheet = canonicalSheet(sheetOf(own, projectId, sheetId))
      const changes = listChangedProps(
        {sheetsById: {[sheetId]: canonicalSheet(from[sheetId])}},
        {sheetsById: {[sheetId]: sheet}},
        {raw: true},
      )
      for (const change of changes) {
        const key = markKey(projectId, change)
        const locations = [...change.raw!.locations]
        for (const loc of marks[key]?.locations ?? []) {
          if (!locations.some((l) => jsonEqual(l, loc))) locations.push(loc)
        }
        const mark = {
          projectId,
          sheetId,
          locations,
          hash: hashAt(sheet, locations),
        }
        if (hashAt(ownSheet, locations) !== mark.hash) marks[key] = mark
        else if (own.agentEdits?.[key]) marks[key] = own.agentEdits[key]
        else delete marks[key]
      }
    }
  }
  return withMarks(next, holding(marks, next))
}

/** Whether two states are the same, whoever made the edits. */
export const sameApartFromAgentEdits = (a: Historic, b: Historic) =>
  jsonEqual(withMarks(a, NO_MARKS), withMarks(b, NO_MARKS))

/** Tells whether an agent made a change, and nobody edited the prop since. */
export function agentEditLookup(s: Historic): (
  change: Pick<ChangedProp, 'sheetId' | 'objectKey' | 'path'> & {
    projectId: string
  },
) => boolean {
  if (!s.agentEdits) return () => false
  // Checked again: a drag in progress shows in `s` before marks are pruned.
  const marks = holding(s.agentEdits, s)
  return (change) => markKey(change.projectId, change) in marks
}
