import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isUntouchedDefaultSequence} from '@unseenco/backstage/studio/propEditors/untouchedSequence'
import {isGradientValue} from '@unseenco/backstage-shared/gradients/gradient'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {isColourValue, unlinkedClipsOf} from './merge/diff3'
import {
  colourToHex,
  describeGradient,
  describePath,
  formatNumber,
  nameOfClip,
  summarizeClip,
} from './merge/describe'

/** The `path` of a `created` change, which is about the whole object. */
export const WHOLE_OBJECT_PATH = '(object)'

type StateLike = {sheetsById: Record<string, unknown>}
type Obj = Record<string, unknown>

/** One prop (or other value) that differs between two project states. */
export type ChangedProp = {
  sheetId: string
  /** The sheet object's key; absent for sheet-level values (sequence length…). */
  objectKey?: string
  /**
   * Dotted path to the prop within the object (or the sheet, without one). In
   * a sequence variant other than `default` it starts with the variant's name:
   * `[mobile].position.x`.
   */
  path: string
  /**
   * `value`: a static value. `keyframes`: the prop's sequence track. `clip`: a
   * clip that no prop path links to (Studio's own), as one value.
   * `created`: an object made in Studio, or deleted there. A deleted one has no
   * other changes; the values and keyframes of a new one are listed too.
   */
  kind: 'value' | 'keyframes' | 'clip' | 'created'
  /** The value before and after, formatted for display. */
  from: string
  to: string
  /** With `{raw: true}`: the values themselves and where they live. */
  raw?: ChangedPropRaw
}

/**
 * Where a change lives in a sheet's state. `value`: a path from the sheet's
 * root. `track`: a prop's track in a sequence (its track id can differ
 * between the two states, so it's found by prop path).
 */
export type ChangeLocation =
  | {type: 'value'; path: string[]}
  | {
      type: 'track'
      /** `['sequence']` or `['sequencesById', id]`. */
      sequencePath: string[]
      objectKey: string
      /** The prop's path, decoded. */
      propPath: string[]
    }
  | {
      /** A clip in `trackData`, linked to no prop: found by its track id. */
      type: 'clip'
      sequencePath: string[]
      objectKey: string
      trackId: string
    }
  | {
      /** An object made in Studio, with everything the sheet has for it. */
      type: 'created'
      objectKey: string
    }

export type ChangedPropRaw = {
  /** The value (or, for `keyframes`, the track) before and after. */
  before: unknown
  after: unknown
  /** The prop's path within its object, for an object's prop. */
  propPath?: string[]
  /**
   * Every place the change covers: a sequenced prop that also changed
   * statically has its track and its static value.
   */
  locations: ChangeLocation[]
}

type Push = (p: Omit<ChangedProp, 'sheetId'> & {raw: ChangedPropRaw}) => void

/** A plain object that isn't one value, as colours and paths are. */
const isObject = (v: unknown): v is Obj =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  !isColourValue(v) &&
  !isPathValue(v)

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
  if (isPathValue(v)) return describePath(v)
  if (isGradientValue(v)) return describeGradient(v)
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

/** `'["position","x"]'` → `['position', 'x']`. */
export function decodePropPath(encoded: string): string[] {
  try {
    const parts = JSON.parse(encoded)
    if (Array.isArray(parts)) return parts.map(String)
  } catch {
    // Not encoded: use as is.
  }
  return [encoded]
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

/** An object's prop path for display, naming the variant unless it's `default`. */
const variantPath = (variant: string | undefined, propPath: string[]) =>
  (variant && variant !== DEFAULT_SEQUENCE_VARIANT
    ? [`[${variant}]`, ...propPath]
    : propPath
  ).join('.')

type TrackEntry = {
  /** The prop path as the state stores it (JSON). */
  encoded: string
  propPath: string[]
  trackId: string
  track: unknown
}

/** Each prop's track, by dotted prop path, for one object in a sequence. */
export function tracksByProp(tracks: unknown): Map<string, TrackEntry> {
  const out = new Map<string, TrackEntry>()
  if (!isObject(tracks)) return out
  const ids = isObject(tracks.trackIdByPropPath) ? tracks.trackIdByPropPath : {}
  const data = isObject(tracks.trackData) ? tracks.trackData : {}
  for (const [encoded, trackId] of Object.entries(ids)) {
    const propPath = decodePropPath(encoded)
    out.set(propPath.join('.'), {
      encoded,
      propPath,
      trackId: trackId as string,
      track: data[trackId as string],
    })
  }
  return out
}

/** One line for a clip change: "clip at 0.5s, 1s long", `—` for none. */
const formatClip = (clip: Obj | undefined) =>
  clip === undefined ? '—' : summarizeClip(clip)

/**
 * Changes to the clips of one object that no prop path links to, matched
 * by track id. Each is one change, the clip as a whole.
 */
function diffClips(
  a: unknown,
  b: unknown,
  objectKey: string,
  sequencePath: string[],
  variant: string | undefined,
  push: Push,
) {
  const ca = new Map(unlinkedClipsOf(a).map((c) => [c.trackId, c.data]))
  const cb = new Map(unlinkedClipsOf(b).map((c) => [c.trackId, c.data]))
  // Clips have no prop to name them: the animation does, with the track id
  // added when an object has the same animation more than once.
  const named = new Map<string, Set<string>>()
  for (const [id, data] of [...ca, ...cb]) {
    const name = String(nameOfClip(data))
    named.set(name, (named.get(name) ?? new Set()).add(id))
  }
  for (const trackId of new Set([...ca.keys(), ...cb.keys()])) {
    const before = ca.get(trackId)
    const after = cb.get(trackId)
    if (same(before, after)) continue
    const name = String(nameOfClip((after ?? before)!))
    const label =
      named.get(name)!.size > 1 ? `clip ${name} (${trackId})` : `clip ${name}`
    push({
      objectKey,
      path: variantPath(variant, [label]),
      kind: 'clip',
      from: formatClip(before),
      to: formatClip(after),
      raw: {
        before,
        after,
        locations: [{type: 'clip', sequencePath, objectKey, trackId}],
      },
    })
  }
}

function diffSequence(
  a: unknown,
  b: unknown,
  prefix: string[],
  variant: string | undefined,
  push: Push,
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
          raw: {before: from, after: to, locations: [{type: 'value', path}]},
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
      diffClips(ta[objectKey], tb[objectKey], objectKey, prefix, variant, push)
      for (const path of new Set([...pa.keys(), ...pb.keys()])) {
        const before = pa.get(path)?.track
        const after = pb.get(path)?.track
        if (same(before, after)) continue
        const propPath = (pa.get(path) ?? pb.get(path))!.propPath
        push({
          objectKey,
          path: variantPath(variant, propPath),
          kind: 'keyframes',
          from: formatTrack(before),
          to: formatTrack(after),
          raw: {
            before,
            after,
            propPath,
            locations: [
              {type: 'track', sequencePath: prefix, objectKey, propPath},
            ],
          },
        })
      }
    }
  }
}

const factoryOf = (entry: unknown) =>
  isObject(entry) ? fmt(entry.factory) : '—'

/** The changes in one sheet, `sheetId` left for the caller to add. */
function diffSheet(a: unknown, b: unknown, pushAny: Push) {
  if (a === b) return
  const sa = isObject(a) ? a : {}
  const sb = isObject(b) ? b : {}

  const createdBefore = isObject(sa.createdObjects) ? sa.createdObjects : {}
  const createdAfter = isObject(sb.createdObjects) ? sb.createdObjects : {}
  const isDeleted = (key: string) =>
    key in createdBefore && !(key in createdAfter)
  const push: Push = (p) => {
    const goneWithObject =
      p.kind !== 'created' &&
      p.objectKey !== undefined &&
      isDeleted(p.objectKey) &&
      p.raw.after === undefined
    if (!goneWithObject) pushAny(p)
  }

  const staticByObject =
    (variant: string | undefined) =>
    (objectKey: string, x: unknown, y: unknown) =>
      walkLeaves(x, y, [], (path, from, to) =>
        push({
          objectKey,
          path: variantPath(variant, path),
          kind: 'value',
          from: fmt(from),
          to: fmt(to),
          raw: {
            before: from,
            after: to,
            propPath: path,
            locations: [
              {
                type: 'value',
                path: [
                  ...(variant
                    ? ['staticOverridesByVariant', variant]
                    : ['staticOverrides']),
                  'byObject',
                  objectKey,
                  ...path,
                ],
              },
            ],
          },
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
      diffSequence(x, y, ['sequence'], undefined, push)
    } else if (key === 'sequencesById') {
      const qx = isObject(x) ? x : {}
      const qy = isObject(y) ? y : {}
      for (const id of keysOf(qx, qy))
        diffSequence(qx[id], qy[id], ['sequencesById', id], id, push)
    } else if (key === 'createdObjects') {
      for (const objectKey of keysOf(createdBefore, createdAfter)) {
        const before = createdBefore[objectKey]
        const after = createdAfter[objectKey]
        if (same(before, after)) continue
        push({
          objectKey,
          path: WHOLE_OBJECT_PATH,
          kind: 'created',
          from: factoryOf(before),
          to: factoryOf(after),
          raw: {before, after, locations: [{type: 'created', objectKey}]},
        })
      }
    } else {
      walkLeaves(x, y, [key], (path, from, to) =>
        push({
          path: path.join('.'),
          kind: 'value',
          from: fmt(from),
          to: fmt(to),
          raw: {before: from, after: to, locations: [{type: 'value', path}]},
        }),
      )
    }
  }
}

/**
 * Every prop that differs between `base` and `state`, one entry per sheet,
 * object, sequence variant and prop path. A prop whose value and track both
 * changed (in the same variant) is listed once, as `keyframes`. Sorted by
 * sheet, then object, then path.
 *
 * Identical subtrees are skipped by reference first, so diffing a state
 * against one it shares structure with (Immer drafts do) stays cheap.
 *
 * With `opts.raw`, each change also carries its values and locations.
 */
export function listChangedProps(
  base: StateLike | undefined,
  state: StateLike,
  opts: {raw?: boolean} = {},
): ChangedProp[] {
  const baseSheets = base?.sheetsById ?? {}
  const byKey = new Map<string, ChangedProp & {raw: ChangedPropRaw}>()
  for (const sheetId of keysOf(baseSheets, state.sheetsById)) {
    diffSheet(baseSheets[sheetId], state.sheetsById[sheetId], (p) => {
      const key = `${sheetId}\u0000${p.objectKey ?? ''}\u0000${p.path}`
      const prev = byKey.get(key)
      if (prev?.kind === 'keyframes') {
        prev.raw.locations.push(...p.raw.locations)
        return
      }
      if (prev) p.raw.locations.unshift(...prev.raw.locations)
      byKey.set(key, {sheetId, ...p})
    })
  }
  const cmp = (x = '', y = '') => (x < y ? -1 : x > y ? 1 : 0)
  const all: ChangedProp[] = [...byKey.values()]
  if (!opts.raw) for (const c of all) delete c.raw
  return all.sort(
    (a, b) =>
      cmp(a.sheetId, b.sheetId) ||
      cmp(a.objectKey, b.objectKey) ||
      cmp(a.path, b.path),
  )
}
