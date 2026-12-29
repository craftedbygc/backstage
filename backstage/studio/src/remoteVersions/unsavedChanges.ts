/**
 * The unsaved changes dialog's model: every changed prop of every project,
 * grouped project › sheet › object, plus reverting changes to the saved
 * state. Pure: the dialog feeds it states and runs the revert in a Studio
 * transaction (so it can be undone).
 */
import {listChangedProps, tracksByProp} from './changedProps'
import type {ChangedProp, ChangedPropRaw, ChangeLocation} from './changedProps'
import {jsonEqual} from './merge/diff3'
import {
  readObjectInSheetState,
  writeObjectInSheetState,
} from '@unseenco/backstage-shared/utils/objectInSheetState'
import {sheetDisplayName} from '@unseenco/backstage-shared/utils/sharedObjects'
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import {
  SHEET_CLIPS_LABEL,
  SHEET_SETTINGS_LABEL,
  buildChangeTreeFrom,
  flattenTree,
  objectSteps,
} from './changeTree'
import type {ChangeTreeNode, ChangeTreeStep} from './changeTree'
import {keyframeShape, keyframesOf} from './merge/describe'
import type {Keyframe} from './merge/describe'

type StateLike = {sheetsById: Record<string, unknown>}
type Obj = Record<string, unknown>

export type UnsavedChange = ChangedProp & {
  /** Unique within one listing. */
  id: string
  projectId: string
  raw: ChangedPropRaw
  /** An agent made it, and nobody edited the prop since. */
  byAgent?: boolean
}

export {flattenTree, SHEET_SETTINGS_LABEL}
export type {ChangeTreeNode}

/** Every changed prop of each project against its saved state. */
export function listUnsavedChanges(
  projects: Array<{projectId: string; baseState: unknown; state: unknown}>,
): UnsavedChange[] {
  const out: UnsavedChange[] = []
  for (const {projectId, baseState, state} of projects) {
    const props = listChangedProps(
      baseState as StateLike | undefined,
      state as StateLike,
      {raw: true},
    )
    for (const p of props) {
      out.push({
        ...p,
        raw: p.raw!,
        projectId,
        id: JSON.stringify([projectId, p.sheetId, p.objectKey ?? '', p.path]),
      })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Keyframe summaries

type TrackChangeSummary = {
  /** The prop wasn't sequenced before. */
  sequenced: boolean
  /** The prop isn't sequenced any more. */
  unsequenced: boolean
  added: number
  removed: number
  /** Same keyframe (by id), new time. */
  moved: number
  /** Same keyframe, new value or easing. */
  changed: number
  /** Keyframes after the change. */
  total: number
}

const kfs = (track: unknown): Keyframe[] =>
  track === undefined ? [] : (keyframesOf(track) ?? [])

/**
 * What happened to a track's keyframes. Keyframes are matched by id, then
 * the rest by time (a recreated track has new ids).
 */
export function summarizeTrackChange(
  before: unknown,
  after: unknown,
): TrackChangeSummary {
  const a = kfs(before)
  const b = kfs(after)
  const s: TrackChangeSummary = {
    sequenced: before === undefined && after !== undefined,
    unsequenced: before !== undefined && after === undefined,
    added: 0,
    removed: 0,
    moved: 0,
    changed: 0,
    total: b.length,
  }
  const restA: Keyframe[] = []
  const byId = new Map(b.filter((k) => k.id).map((k) => [k.id!, k]))
  const matched = new Set<Keyframe>()
  const compare = (x: Keyframe, y: Keyframe) => {
    if (x.position !== y.position) s.moved++
    if (!jsonEqual(keyframeShape(x), keyframeShape(y))) s.changed++
  }
  for (const k of a) {
    const other = k.id ? byId.get(k.id) : undefined
    if (other) {
      matched.add(other)
      compare(k, other)
    } else restA.push(k)
  }
  const restB = b.filter((k) => !matched.has(k))
  const byTime = new Map(restB.map((k) => [k.position, k]))
  for (const k of restA) {
    const other = byTime.get(k.position)
    if (other) {
      byTime.delete(k.position)
      compare(k, other)
    } else s.removed++
  }
  s.added = byTime.size
  return s
}

const n = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`

/** One line for a track change: "2 keyframes added · 1 moved". */
export function describeTrackChange(s: TrackChangeSummary): string {
  if (s.sequenced) return `Sequenced · ${n(s.total, 'keyframe')}`
  if (s.unsequenced) return 'No longer sequenced'
  const parts = (
    [
      ['added', s.added],
      ['removed', s.removed],
      ['moved', s.moved],
      ['edited', s.changed],
    ] as const
  )
    .filter(([, count]) => count > 0)
    .map(([what, count], i) =>
      i === 0 ? `${n(count, 'keyframe')} ${what}` : `${count} ${what}`,
    )
  return parts.length ? parts.join(' · ') : 'Track settings changed'
}

// ---------------------------------------------------------------------------
// Tree

/** The label of a change's object row: its full key. */
export const objectLabel = (c: Pick<ChangedProp, 'objectKey'>) =>
  c.objectKey === undefined
    ? SHEET_SETTINGS_LABEL
    : isWholeSheetKey(c.objectKey)
      ? SHEET_CLIPS_LABEL
      : c.objectKey

/** The groups a change is in, shallow to deep: project, sheet, folders, object. */
export function changeSteps(
  c: Pick<UnsavedChange, 'projectId' | 'sheetId' | 'objectKey'>,
): ChangeTreeStep[] {
  return [
    {key: JSON.stringify([c.projectId]), label: c.projectId, level: 'project'},
    {
      key: JSON.stringify([c.projectId, c.sheetId]),
      label: sheetDisplayName(c.sheetId),
      level: 'sheet',
    },
    ...objectSteps([c.projectId, c.sheetId], c.objectKey),
  ]
}

/**
 * The keys of the groups a change is in (see `changeSteps`). A change
 * matches a tree node when the node's key is one of these.
 */
export const groupKeysOf = (
  c: Pick<UnsavedChange, 'projectId' | 'sheetId' | 'objectKey'>,
): string[] => changeSteps(c).map((s) => s.key)

/**
 * Changes grouped project › sheet › folders › object, in the changes'
 * order, with how many changes each group holds. With `showProjects: false`
 * the roots are the sheets (one project).
 */
export function buildChangeTree(
  changes: UnsavedChange[],
  {showProjects}: {showProjects: boolean},
): ChangeTreeNode[] {
  return buildChangeTreeFrom(changes, (c) =>
    showProjects ? changeSteps(c) : changeSteps(c).slice(1),
  )
}

/**
 * Changes whose project, sheet, object, prop path or values contain every
 * word of the query (case-insensitive).
 */
export function filterChanges(
  changes: UnsavedChange[],
  query: string,
): UnsavedChange[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return changes
  return changes.filter((c) => {
    const hay = [
      c.projectId,
      sheetDisplayName(c.sheetId),
      objectLabel(c),
      c.path,
      c.from,
      c.to,
    ]
      .join('\u0000')
      .toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

// ---------------------------------------------------------------------------
// Revert

const isObj = (v: unknown): v is Obj =>
  !!v && typeof v === 'object' && !Array.isArray(v)

function getIn(root: unknown, path: string[]): unknown {
  let v = root
  for (const k of path) {
    if (!isObj(v)) return undefined
    v = v[k]
  }
  return v
}

/** The object at `path`, created (as `{}`) where missing. */
function ensureIn(root: Obj, path: string[]): Obj {
  let v = root
  for (const k of path) {
    if (!isObj(v[k])) v[k] = {}
    v = v[k] as Obj
  }
  return v
}

const clone = <T>(v: T): T =>
  v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T)

/**
 * Deletes `path` from `draft`, then each parent left empty that the base
 * doesn't have either (so the reverted state reads like the saved one).
 */
function deleteIn(draft: Obj, base: unknown, path: string[]) {
  const parent = getIn(draft, path.slice(0, -1))
  if (!isObj(parent)) return
  delete parent[path[path.length - 1]]
  for (let i = path.length - 1; i > 0; i--) {
    const at = path.slice(0, i)
    const v = getIn(draft, at)
    if (!isObj(v) || Object.keys(v).length > 0) return
    if (getIn(base, at) !== undefined) return
    const up = getIn(draft, at.slice(0, -1)) as Obj
    delete up[at[at.length - 1]]
  }
}

function revertValue(sheet: Obj, baseSheet: unknown, path: string[]) {
  const before = getIn(baseSheet, path)
  if (before === undefined) {
    deleteIn(sheet, baseSheet, path)
    return
  }
  const parent = ensureIn(sheet, path.slice(0, -1))
  parent[path[path.length - 1]] = clone(before)
}

/**
 * The sequence at `sequencePath` in `sheet`. If it's gone and the saved state
 * has something to bring back (`restoring`), it comes back with the saved
 * settings and no tracks.
 */
function sequenceToRevert(
  sheet: Obj,
  baseSheet: unknown,
  sequencePath: string[],
  restoring: boolean,
): Obj | undefined {
  const seq = getIn(sheet, sequencePath)
  if (isObj(seq)) return seq
  if (!restoring) return undefined
  const restored = {
    ...clone(getIn(baseSheet, sequencePath) as Obj),
    tracksByObject: {},
  }
  ensureIn(sheet, sequencePath.slice(0, -1))[
    sequencePath[sequencePath.length - 1]
  ] = restored
  return restored
}

function revertTrack(
  sheet: Obj,
  baseSheet: unknown,
  loc: Extract<ChangeLocation, {type: 'track'}>,
) {
  const dotted = loc.propPath.join('.')
  const baseSeq = getIn(baseSheet, loc.sequencePath)
  const baseEntry = tracksByProp(
    getIn(baseSeq, ['tracksByObject', loc.objectKey]),
  ).get(dotted)

  const seq = sequenceToRevert(sheet, baseSheet, loc.sequencePath, !!baseEntry)
  if (!seq) return
  const tracks = getIn(seq, ['tracksByObject', loc.objectKey])
  const current = tracksByProp(tracks).get(dotted)
  if (current && isObj(tracks)) {
    delete (tracks.trackIdByPropPath as Obj)[current.encoded]
    if (isObj(tracks.trackData)) delete tracks.trackData[current.trackId]
  }
  if (baseEntry) {
    const into = ensureIn(seq as Obj, ['tracksByObject', loc.objectKey])
    ensureIn(into, ['trackIdByPropPath'])[baseEntry.encoded] = baseEntry.trackId
    ensureIn(into, ['trackData'])[baseEntry.trackId] = clone(baseEntry.track)
  }
}

function revertClip(
  sheet: Obj,
  baseSheet: unknown,
  loc: Extract<ChangeLocation, {type: 'clip'}>,
) {
  const baseClip = getIn(getIn(baseSheet, loc.sequencePath), [
    'tracksByObject',
    loc.objectKey,
    'trackData',
    loc.trackId,
  ])
  const seq = sequenceToRevert(sheet, baseSheet, loc.sequencePath, !!baseClip)
  if (!seq) return
  const tracks = getIn(seq, ['tracksByObject', loc.objectKey])
  if (isObj(tracks) && isObj(tracks.trackData)) {
    delete tracks.trackData[loc.trackId]
  }
  if (baseClip) {
    const into = ensureIn(seq, ['tracksByObject', loc.objectKey])
    ensureIn(into, ['trackIdByPropPath'])
    ensureIn(into, ['trackData'])[loc.trackId] = clone(baseClip)
  }
}

/**
 * Puts each change back the way the saved state has it, in a project's
 * state (an Immer draft, or any mutable copy). `base` is the saved state.
 */
export function revertChangesInState(
  draft: StateLike,
  base: StateLike | undefined,
  changes: Array<Pick<UnsavedChange, 'sheetId' | 'raw'>>,
) {
  for (const c of changes) {
    const baseSheet = base?.sheetsById[c.sheetId]
    if (!isObj(draft.sheetsById[c.sheetId])) {
      if (baseSheet === undefined) continue
      draft.sheetsById[c.sheetId] = {}
    }
    const sheet = draft.sheetsById[c.sheetId] as Obj
    for (const loc of c.raw.locations) {
      if (loc.type === 'value') revertValue(sheet, baseSheet, loc.path)
      else if (loc.type === 'clip') revertClip(sheet, baseSheet, loc)
      else if (loc.type === 'created')
        writeObjectInSheetState(
          sheet,
          loc.objectKey,
          readObjectInSheetState(baseSheet as Obj | undefined, loc.objectKey),
        )
      else revertTrack(sheet, baseSheet, loc)
    }
  }
}
