import {isUntouchedDefaultSequence} from '@unseenco/backstage/studio/propEditors/untouchedSequence'
import {isColourValue} from './merge/diff3'
import {colourToHex, formatNumber} from './merge/describe'

type StateLike = {sheetsById: Record<string, unknown>}
type Obj = Record<string, unknown>

/** One prop (or other value) that differs between two project states. */
export type ChangedProp = {
  sheetId: string
  /** The sheet object's key; absent for sheet-level values (sequence length…). */
  objectKey?: string
  /** Dotted path to the prop within the object (or the sheet, without one). */
  path: string
  /** `value`: a static value. `keyframes`: the prop's sequence track. */
  kind: 'value' | 'keyframes'
  /** The value before and after, formatted for display. */
  from: string
  to: string
}

/** A plain object that isn't a colour (colours are one value, not four). */
const isObject = (v: unknown): v is Obj =>
  !!v && typeof v === 'object' && !Array.isArray(v) && !isColourValue(v)

const keysOf = (a: unknown, b: unknown) =>
  new Set([
    ...Object.keys(isObject(a) ? a : {}),
    ...Object.keys(isObject(b) ? b : {}),
  ])

const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * A value as the summary shows it: short, rounded numbers, colours as hex,
 * `—` for none.
 */
export function formatChangedValue(v: unknown): string {
  if (v === undefined || v === null) return '—'
  if (typeof v === 'number') return formatNumber(v).replace(/^-0$/, '0')
  if (isColourValue(v)) return colourToHex(v)
  if (typeof v === 'string') return v
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  const json = JSON.stringify(v)
  return json.length > 24 ? json.slice(0, 23) + '…' : json
}

const fmt = formatChangedValue

/**
 * Calls `emit` for each leaf value that differs between `a` and `b`. An
 * object on one side only emits its leaves, plus the value it replaced.
 */
function walkLeaves(
  a: unknown,
  b: unknown,
  path: string[],
  emit: (path: string[], from: unknown, to: unknown) => void,
) {
  if (a === b) return
  if (isObject(a) && isObject(b)) {
    for (const k of keysOf(a, b)) walkLeaves(a[k], b[k], [...path, k], emit)
    return
  }
  if (isObject(a)) {
    walkLeaves(a, {}, path, emit)
    if (b !== undefined) emit(path, undefined, b)
    return
  }
  if (isObject(b)) {
    walkLeaves({}, b, path, emit)
    if (a !== undefined) emit(path, a, undefined)
    return
  }
  if (a === undefined && b === undefined) return
  if (!same(a, b)) emit(path, a, b)
}

/** `'["position","x"]'` → `position.x`. */
function decodePropPath(encoded: string): string {
  try {
    const parts = JSON.parse(encoded)
    if (Array.isArray(parts)) return parts.join('.')
  } catch {
    // Not encoded: show as is.
  }
  return encoded
}

const keyframeCount = (track: unknown): number | undefined => {
  const kfs = isObject(track) ? track.keyframes : undefined
  return Array.isArray(kfs) ? kfs.length : undefined
}

const formatTrack = (track: unknown): string => {
  if (track === undefined) return '—'
  const n = keyframeCount(track)
  return n === undefined ? 'track' : `${n} ${n === 1 ? 'key' : 'keys'}`
}

/** Each prop's track, by decoded prop path, for one object in a sequence. */
function tracksByProp(tracks: unknown): Map<string, unknown> {
  const out = new Map<string, unknown>()
  if (!isObject(tracks)) return out
  const ids = isObject(tracks.trackIdByPropPath) ? tracks.trackIdByPropPath : {}
  const data = isObject(tracks.trackData) ? tracks.trackData : {}
  for (const [encoded, trackId] of Object.entries(ids)) {
    out.set(decodePropPath(encoded), data[trackId as string])
  }
  return out
}

function diffSequence(
  a: unknown,
  b: unknown,
  prefix: string[],
  push: (p: Omit<ChangedProp, 'sheetId'>) => void,
) {
  if (a === b) return
  // An untouched default sequence is what a reset leaves behind: not a change.
  if (isUntouchedDefaultSequence(a)) a = undefined
  if (isUntouchedDefaultSequence(b)) b = undefined
  const sa = isObject(a) ? a : {}
  const sb = isObject(b) ? b : {}
  for (const key of keysOf(sa, sb)) {
    if (key !== 'tracksByObject') {
      walkLeaves(sa[key], sb[key], [...prefix, key], (path, from, to) =>
        push({
          path: path.join('.'),
          kind: 'value',
          from: fmt(from),
          to: fmt(to),
        }),
      )
      continue
    }
    const ta = isObject(sa.tracksByObject) ? sa.tracksByObject : {}
    const tb = isObject(sb.tracksByObject) ? sb.tracksByObject : {}
    for (const objectKey of keysOf(ta, tb)) {
      if (ta[objectKey] === tb[objectKey]) continue
      const pa = tracksByProp(ta[objectKey])
      const pb = tracksByProp(tb[objectKey])
      for (const path of new Set([...pa.keys(), ...pb.keys()])) {
        const before = pa.get(path)
        const after = pb.get(path)
        if (same(before, after)) continue
        push({
          objectKey,
          path,
          kind: 'keyframes',
          from: formatTrack(before),
          to: formatTrack(after),
        })
      }
    }
  }
}

/** The changes in one sheet, `sheetId` left for the caller to add. */
function diffSheet(
  a: unknown,
  b: unknown,
  push: (p: Omit<ChangedProp, 'sheetId'>) => void,
) {
  if (a === b) return
  const sa = isObject(a) ? a : {}
  const sb = isObject(b) ? b : {}

  const staticByObject =
    (variant: string | undefined) =>
    (objectKey: string, x: unknown, y: unknown) =>
      walkLeaves(x, y, [], (path, from, to) =>
        push({
          objectKey,
          path: (variant ? [`[${variant}]`, ...path] : path).join('.'),
          kind: 'value',
          from: fmt(from),
          to: fmt(to),
        }),
      )

  for (const key of keysOf(sa, sb)) {
    const x = sa[key]
    const y = sb[key]
    if (x === y) continue
    if (key === 'staticOverrides') {
      const bx = isObject(x) && isObject(x.byObject) ? x.byObject : {}
      const by = isObject(y) && isObject(y.byObject) ? y.byObject : {}
      const each = staticByObject(undefined)
      for (const objectKey of keysOf(bx, by))
        each(objectKey, bx[objectKey], by[objectKey])
    } else if (key === 'staticOverridesByVariant') {
      const vx = isObject(x) ? x : {}
      const vy = isObject(y) ? y : {}
      for (const variant of keysOf(vx, vy)) {
        const ox = vx[variant]
        const oy = vy[variant]
        const bx = isObject(ox) && isObject(ox.byObject) ? ox.byObject : {}
        const by = isObject(oy) && isObject(oy.byObject) ? oy.byObject : {}
        const each = staticByObject(variant)
        for (const objectKey of keysOf(bx, by))
          each(objectKey, bx[objectKey], by[objectKey])
      }
    } else if (key === 'sequence') {
      diffSequence(x, y, ['sequence'], push)
    } else if (key === 'sequencesById') {
      const qx = isObject(x) ? x : {}
      const qy = isObject(y) ? y : {}
      for (const id of keysOf(qx, qy))
        diffSequence(qx[id], qy[id], ['sequencesById', id], push)
    } else {
      walkLeaves(x, y, [key], (path, from, to) =>
        push({
          path: path.join('.'),
          kind: 'value',
          from: fmt(from),
          to: fmt(to),
        }),
      )
    }
  }
}

/**
 * Every prop that differs between `base` and `state`, one entry per sheet,
 * object and prop path. A prop whose value and track both changed is listed
 * once, as `keyframes`. Sorted by sheet, then object, then path.
 *
 * Identical subtrees are skipped by reference first, so diffing a state
 * against one it shares structure with (Immer drafts do) stays cheap.
 */
export function listChangedProps(
  base: StateLike | undefined,
  state: StateLike,
): ChangedProp[] {
  const baseSheets = base?.sheetsById ?? {}
  const byKey = new Map<string, ChangedProp>()
  for (const sheetId of keysOf(baseSheets, state.sheetsById)) {
    diffSheet(baseSheets[sheetId], state.sheetsById[sheetId], (p) => {
      const key = `${sheetId}\u0000${p.objectKey ?? ''}\u0000${p.path}`
      if (byKey.get(key)?.kind === 'keyframes') return
      byKey.set(key, {sheetId, ...p})
    })
  }
  const cmp = (x = '', y = '') => (x < y ? -1 : x > y ? 1 : 0)
  return [...byKey.values()].sort(
    (a, b) =>
      cmp(a.sheetId, b.sheetId) ||
      cmp(a.objectKey, b.objectKey) ||
      cmp(a.path, b.path),
  )
}
