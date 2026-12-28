/**
 * Three-way merge of project states (`OnDiskState`), for merging a remote
 * version into local state.
 *
 * - base: the state the remote build shipped (the version's `baseState`)
 * - theirs: the remote version's state
 * - mine: the local state
 *
 * States are split into small units that merge on their own:
 * - `static`: one leaf value of a static override, per object, per variant. Of a
 *   path (`types.path`) that every side has, each point, look key and setting
 * - `keyframe`: one keyframe, matched by id, when every side has the same
 *   track for that prop
 * - `track`: a whole track, when the sides disagree on which track (or
 *   whether there is one) animates a prop
 * - `gsapClip`: a GSAP, Anime.js or animation clip track, as one value. Linked
 *   to a prop path, it's matched by that path; Studio's own clips aren't
 *   (they're in `trackData` only), so those are matched by object and track id.
 *   The same GSAP or Anime.js animation added on both sides under different
 *   track ids is one clip. An animation clip can be on a timeline many times,
 *   so there only two identical ones are.
 * - `sequenceLength`: a sequence's `length` + `subUnitsPerUnit`
 * - `object`: an object's membership of a sequence variant
 * - `created`: an object made in Studio that isn't on every side, whole: its
 *   entry in the sheet's list, values and tracks. Those have no units of
 *   their own then, so an object is never left without its values, nor values
 *   without their object.
 * - `other`: any other sheet field, compared whole
 *
 * A unit changed on one side only is taken from that side; changed the same
 * way on both, it's "same"; changed differently, it's a conflict for the
 * person to pick.
 *
 * Pure functions, no Studio imports: unit-tested on fixture states.
 */
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  readObjectInSheetState,
  writeObjectInSheetState,
} from '@unseenco/backstage-shared/utils/objectInSheetState'
import type {ObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import {placeLike} from '@unseenco/backstage-shared/paths/mergePaths'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'

type MergeKind =
  | 'static'
  | 'keyframe'
  | 'track'
  | 'gsapClip'
  | 'sequenceLength'
  | 'object'
  | 'created'
  | 'other'

export type MergePath = {
  sheetId: string
  /** Sequence variant for sequence units, static-override variant for static ones. `default` when not a variant. */
  variant?: string
  objectKey?: string
  /** Prop path, e.g. `['position', 'x']`. */
  prop?: Array<string | number>
  keyframeId?: string
  /** Track id of a clip that isn't linked to a prop path. */
  clipId?: string
  /** Name of the sheet field, for `other` units. */
  field?: string
}

type MergeSide = 'theirs' | 'mine' | 'same' | 'conflict'
export type MergePick = 'theirs' | 'mine' | 'base'

export type MergeChange = {
  /** Stable id of the unit; the same in every plan for these states. */
  id: string
  path: MergePath
  kind: MergeKind
  /** Relative to base, of the side that changed (theirs for conflicts). */
  op: 'add' | 'remove' | 'modify'
  /** `undefined` where the unit doesn't exist on that side. */
  base?: unknown
  theirs?: unknown
  mine?: unknown
  side: MergeSide
  /** `null`: an unresolved conflict. */
  pick: MergePick | null
}

export type MergePlan = {
  changes: MergeChange[]
  /** Changes that merged without a choice: one side changed, or both the same way. */
  autoMerged: number
  conflicts: number
}

// ---------------------------------------------------------------------------
// Helpers

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json =>
  !!v && typeof v === 'object' && !Array.isArray(v)

const clone = <T>(v: T): T =>
  v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T)

/** Structural equality for JSON values; key order doesn't matter. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]))
  if (isObject(a) && isObject(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined)
    const kb = Object.keys(b).filter((k) => b[k] !== undefined)
    return ka.length === kb.length && ka.every((k) => jsonEqual(a[k], b[k]))
  }
  return false
}

const DEFAULT = 'default'

/**
 * A copy with the deprecated `sheet.sequence` folded into
 * `sheet.sequencesById.default` (which wins when both exist, as in core).
 */
export function normalizeState(state: OnDiskState): OnDiskState {
  const out = clone(state) as unknown as {
    sheetsById: Record<string, Json>
  }
  for (const sheet of Object.values(out.sheetsById)) {
    if (!isObject(sheet)) continue
    if (sheet.sequence !== undefined) {
      const byId = (sheet.sequencesById ?? {}) as Json
      if (byId[DEFAULT] === undefined) byId[DEFAULT] = sheet.sequence
      sheet.sequencesById = byId
      delete sheet.sequence
    }
  }
  return out as unknown as OnDiskState
}

function decodePropPath(encoded: string): Array<string | number> {
  try {
    const parsed = JSON.parse(encoded)
    if (Array.isArray(parsed)) return parsed
  } catch {
    // Not JSON: keep it as one segment.
  }
  return [encoded]
}

// ---------------------------------------------------------------------------
// Units

/** Where a unit lives, enough to read and write it. */
type UnitAddress =
  | {
      kind: 'static'
      sheetId: string
      /** `undefined`: `staticOverrides`; else `staticOverridesByVariant[variant]` */
      variant?: string
      objectKey: string
      leaf: string[]
    }
  | {
      /** A point, look key or setting of a path that every side has. */
      kind: 'pathPart'
      sheetId: string
      variant?: string
      objectKey: string
      leaf: string[]
      part: PathPart
    }
  | {kind: 'sequenceLength'; sheetId: string; seqId: string}
  | {
      kind: 'track' | 'gsapClip'
      sheetId: string
      seqId: string
      objectKey: string
      propEncoded: string
    }
  | {
      kind: 'unsequenced'
      sheetId: string
      seqId: string
      objectKey: string
      propEncoded: string
    }
  | {
      kind: 'keyframe'
      sheetId: string
      seqId: string
      objectKey: string
      propEncoded: string
      trackId: string
      keyframeId: string
    }
  | {
      /** A clip in `trackData` that no prop path links to. */
      kind: 'clip'
      sheetId: string
      seqId: string
      objectKey: string
      /** Identifies the clip on every side: its id where the sides share it, else the remote one. */
      trackId: string
      /** Every track id this clip has across the sides. */
      aliases: string[]
    }
  | {kind: 'object'; sheetId: string; variant: string; objectKey: string}
  | {kind: 'created'; sheetId: string; objectKey: string}
  | {kind: 'other'; sheetId: string; field: string}

type Unit = {address: UnitAddress; value: unknown}

type PathPart = {
  list: 'points' | 'look' | 'settings'
  /** The point's or key's id, or the setting's name. */
  id: string
  /** Its place in the list. Only for the label. */
  index: number
}

const KNOWN_SHEET_FIELDS = new Set([
  'staticOverrides',
  'staticOverridesByVariant',
  'sequence',
  'sequencesById',
  'variantObjectOverrides',
  'createdObjects',
])

function unitId(a: UnitAddress): string {
  switch (a.kind) {
    case 'static':
      return JSON.stringify([
        's',
        a.sheetId,
        a.variant ?? null,
        a.objectKey,
        a.leaf,
      ])
    case 'pathPart':
      return JSON.stringify([
        'p',
        a.sheetId,
        a.variant ?? null,
        a.objectKey,
        a.leaf,
        a.part.list,
        a.part.id,
      ])
    case 'sequenceLength':
      return JSON.stringify(['L', a.sheetId, a.seqId])
    case 'track':
    case 'gsapClip':
      // Same id for both kinds: the kind depends on the sides.
      return JSON.stringify([
        't',
        a.sheetId,
        a.seqId,
        a.objectKey,
        a.propEncoded,
      ])
    case 'unsequenced':
      return JSON.stringify([
        'u',
        a.sheetId,
        a.seqId,
        a.objectKey,
        a.propEncoded,
      ])
    case 'clip':
      return JSON.stringify(['c', a.sheetId, a.seqId, a.objectKey, a.trackId])
    case 'keyframe':
      return JSON.stringify([
        'k',
        a.sheetId,
        a.seqId,
        a.objectKey,
        a.propEncoded,
        a.keyframeId,
      ])
    case 'object':
      return JSON.stringify(['o', a.sheetId, a.variant, a.objectKey])
    case 'created':
      return JSON.stringify(['m', a.sheetId, a.objectKey])
    case 'other':
      return JSON.stringify(['x', a.sheetId, a.field])
  }
}

const COLOUR_CHANNELS = ['r', 'g', 'b', 'a']

/** An rgba value (`types.rgba`): merged as one value, not per channel. */
export function isColourValue(
  v: unknown,
): v is {r: number; g: number; b: number; a: number} {
  if (!isObject(v)) return false
  const keys = Object.keys(v)
  return (
    keys.length === 4 && COLOUR_CHANNELS.every((k) => typeof v[k] === 'number')
  )
}

function collectStatic(
  units: Map<string, Unit>,
  sheetId: string,
  variant: string | undefined,
  byObject: unknown,
) {
  if (!isObject(byObject)) return
  for (const [objectKey, props] of Object.entries(byObject)) {
    const walk = (value: unknown, leaf: string[]) => {
      if (isObject(value) && !isColourValue(value) && !isPathValue(value)) {
        for (const [k, v] of Object.entries(value)) walk(v, [...leaf, k])
        return
      }
      if (value === undefined) return
      const address: UnitAddress = {
        kind: 'static',
        sheetId,
        variant,
        objectKey,
        leaf,
      }
      units.set(unitId(address), {address, value})
    }
    walk(props, [])
  }
}

/** The points, look keys and settings of a path, each a unit. */
function unitsOfPath(
  address: Extract<UnitAddress, {kind: 'static'}>,
  {type: _type, points, look, ...settings}: PathValue,
): Unit[] {
  const listed = (list: 'points' | 'look', items: Array<{id: string}>) =>
    items.map((value, index) => ({list, id: value.id, index, value}))
  return [
    ...listed('points', points),
    ...listed('look', look),
    ...Object.entries(settings).map(([id, value], index) => ({
      list: 'settings' as const,
      id,
      index,
      value: value as unknown,
    })),
  ].map(({value, ...part}) => ({
    address: {...address, kind: 'pathPart', part},
    value,
  }))
}

/** Splits up the paths that all sides have. One that some don't have is one value. */
function splitPaths(all: Map<string, Sides<Unit>>) {
  for (const [id, units] of [...all]) {
    const sides = ['base', 'theirs', 'mine'] as const
    const paths = sides.map((side) => units[side]?.value)
    const address = units.base?.address
    if (address?.kind !== 'static' || !paths.every(isPathValue)) continue
    all.delete(id)
    paths.forEach((path, i) => {
      for (const unit of unitsOfPath(address, path)) {
        const partId = unitId(unit.address)
        all.set(partId, {...all.get(partId), [sides[i]]: unit})
      }
    })
  }
}

type TrackBinding = {trackId: string; data: Json | undefined}

function trackBindings(
  seq: Json,
): Map<string, {objectKey: string; propEncoded: string} & TrackBinding> {
  const out = new Map<
    string,
    {objectKey: string; propEncoded: string} & TrackBinding
  >()
  const byObject = isObject(seq.tracksByObject) ? seq.tracksByObject : {}
  for (const [objectKey, tracks] of Object.entries(byObject)) {
    if (!isObject(tracks) || !isObject(tracks.trackIdByPropPath)) continue
    const data = isObject(tracks.trackData) ? tracks.trackData : {}
    for (const [propEncoded, trackId] of Object.entries(
      tracks.trackIdByPropPath,
    )) {
      if (typeof trackId !== 'string') continue
      out.set(JSON.stringify([objectKey, propEncoded]), {
        objectKey,
        propEncoded,
        trackId,
        data: isObject(data[trackId]) ? (data[trackId] as Json) : undefined,
      })
    }
  }
  return out
}

export type Clip = {trackId: string; data: Json}

const CLIP_TYPES: unknown[] = ['GsapClipTrack', 'SequenceClipTrack']

/**
 * The clips of one object's tracks that no prop path links to: the ones Studio
 * makes, which are in `trackData` only.
 */
export function unlinkedClipsOf(tracks: unknown): Clip[] {
  if (!isObject(tracks) || !isObject(tracks.trackData)) return []
  const linked = new Set(
    isObject(tracks.trackIdByPropPath)
      ? Object.values(tracks.trackIdByPropPath)
      : [],
  )
  const clips: Clip[] = []
  for (const [trackId, data] of Object.entries(tracks.trackData)) {
    if (
      isObject(data) &&
      CLIP_TYPES.includes(data.type) &&
      !linked.has(trackId)
    )
      clips.push({trackId, data})
  }
  return clips
}

/** The unlinked clips of a sequence, by object. */
function unlinkedClips(seq: Json): Map<string, Clip[]> {
  const out = new Map<string, Clip[]>()
  const byObject = isObject(seq.tracksByObject) ? seq.tracksByObject : {}
  for (const [objectKey, tracks] of Object.entries(byObject)) {
    const clips = unlinkedClipsOf(tracks)
    if (clips.length) out.set(objectKey, clips)
  }
  return out
}

/** Whether two clips, one added on each side, are the same one. */
const isSameNewClip = (a: Json, b: Json) =>
  a.type === 'GsapClipTrack'
    ? typeof a.gsapAnimationId === 'string' &&
      a.gsapAnimationId === b.gsapAnimationId
    : jsonEqual(a, b)

type Sides<T> = {base?: T; theirs?: T; mine?: T}

/** The objects made in Studio whose list entries differ between the sides. */
function objectsMergedWhole(sheets: Array<Json | undefined>): Set<string> {
  const lists = sheets.map((s) =>
    s && isObject(s.createdObjects) ? s.createdObjects : {},
  )
  return new Set(
    lists
      .flatMap((list) => Object.keys(list))
      .filter((key) => lists.some((l) => !jsonEqual(l[key], lists[0][key]))),
  )
}

/** Every unit of the three states, keyed by unit id. */
function collectUnits(states: Sides<OnDiskState>): Map<string, Sides<Unit>> {
  const all = new Map<string, Sides<Unit>>()
  /** The objects of the sheet being collected that are one unit each. */
  let whole = new Set<string>()
  const put = (side: keyof Sides<Unit>, unit: Unit) => {
    if (
      unit.address.kind !== 'created' &&
      'objectKey' in unit.address &&
      whole.has(unit.address.objectKey)
    )
      return
    const id = unitId(unit.address)
    const entry = all.get(id) ?? {}
    entry[side] = unit
    all.set(id, entry)
  }

  const sides = ['base', 'theirs', 'mine'] as const
  const sheetsOf = (s: OnDiskState | undefined) =>
    (s?.sheetsById ?? {}) as unknown as Record<string, Json>

  // Sequence tracks first: which props have the same track on every side
  // decides between keyframe units and whole-track units.
  const sheetIds = new Set(
    sides.flatMap((side) => Object.keys(sheetsOf(states[side]))),
  )
  for (const sheetId of sheetIds) {
    const sheet = (side: (typeof sides)[number]) =>
      sheetsOf(states[side])[sheetId] as Json | undefined

    whole = objectsMergedWhole(sides.map(sheet))
    for (const objectKey of whole) {
      for (const side of sides) {
        const value = readObjectInSheetState(sheet(side), objectKey)
        if (value) {
          put(side, {address: {kind: 'created', sheetId, objectKey}, value})
        }
      }
    }

    // Static overrides and anything else on the sheet.
    for (const side of sides) {
      const s = sheet(side)
      if (!s) continue
      const units = new Map<string, Unit>()
      collectStatic(
        units,
        sheetId,
        undefined,
        isObject(s.staticOverrides) ? s.staticOverrides.byObject : undefined,
      )
      if (isObject(s.staticOverridesByVariant)) {
        for (const [variant, v] of Object.entries(s.staticOverridesByVariant))
          collectStatic(
            units,
            sheetId,
            variant,
            isObject(v) ? v.byObject : undefined,
          )
      }
      if (isObject(s.variantObjectOverrides)) {
        for (const [variant, keys] of Object.entries(
          s.variantObjectOverrides,
        )) {
          if (!Array.isArray(keys)) continue
          for (const objectKey of keys) {
            if (typeof objectKey !== 'string') continue
            const address: UnitAddress = {
              kind: 'object',
              sheetId,
              variant,
              objectKey,
            }
            units.set(unitId(address), {address, value: true})
          }
        }
      }
      for (const [field, value] of Object.entries(s)) {
        if (KNOWN_SHEET_FIELDS.has(field) || value === undefined) continue
        const address: UnitAddress = {kind: 'other', sheetId, field}
        units.set(unitId(address), {address, value})
      }
      for (const unit of units.values()) put(side, unit)
    }

    // Sequences.
    const seqsOf = (side: (typeof sides)[number]) => {
      const s = sheet(side)
      return (s && isObject(s.sequencesById) ? s.sequencesById : {}) as Record<
        string,
        Json
      >
    }
    const seqIds = new Set(sides.flatMap((side) => Object.keys(seqsOf(side))))
    for (const seqId of seqIds) {
      const seq = (side: (typeof sides)[number]) => {
        const v = seqsOf(side)[seqId]
        return isObject(v) ? v : undefined
      }

      for (const side of sides) {
        const s = seq(side)
        if (!s) continue
        const address: UnitAddress = {kind: 'sequenceLength', sheetId, seqId}
        put(side, {
          address,
          value: {length: s.length, subUnitsPerUnit: s.subUnitsPerUnit},
        })

        // Props explicitly made static on this sequence.
        const byObject = isObject(s.tracksByObject) ? s.tracksByObject : {}
        for (const [objectKey, tracks] of Object.entries(byObject)) {
          if (!isObject(tracks) || !Array.isArray(tracks.unsequencedPropPaths))
            continue
          for (const propEncoded of tracks.unsequencedPropPaths) {
            if (typeof propEncoded !== 'string') continue
            const a: UnitAddress = {
              kind: 'unsequenced',
              sheetId,
              seqId,
              objectKey,
              propEncoded,
            }
            put(side, {address: a, value: true})
          }
        }
      }

      const bindings = {
        base: seq('base') && trackBindings(seq('base')!),
        theirs: seq('theirs') && trackBindings(seq('theirs')!),
        mine: seq('mine') && trackBindings(seq('mine')!),
      }
      const propKeys = new Set(
        sides.flatMap((side) => [...(bindings[side]?.keys() ?? [])]),
      )
      for (const propKey of propKeys) {
        const b = {
          base: bindings.base?.get(propKey),
          theirs: bindings.theirs?.get(propKey),
          mine: bindings.mine?.get(propKey),
        }
        const any = (b.base ?? b.theirs ?? b.mine)!
        const {objectKey, propEncoded} = any
        const present = sides.filter((side) => b[side])
        const sameTrack =
          present.length === 3 &&
          present.every((side) => b[side]!.trackId === any.trackId)
        const types = present.map((side) => b[side]!.data?.type)

        if (sameTrack && types.every((t) => t === 'BasicKeyframedTrack')) {
          // Keyframes merge one by one.
          for (const side of sides) {
            const keyframes = b[side]!.data!.keyframes
            if (!Array.isArray(keyframes)) continue
            for (const kf of keyframes) {
              if (!isObject(kf) || typeof kf.id !== 'string') continue
              const address: UnitAddress = {
                kind: 'keyframe',
                sheetId,
                seqId,
                objectKey,
                propEncoded,
                trackId: any.trackId,
                keyframeId: kf.id,
              }
              put(side, {address, value: kf})
            }
          }
          continue
        }

        const kind =
          sameTrack && types.every((t) => t === 'GsapClipTrack')
            ? 'gsapClip'
            : 'track'
        for (const side of present) {
          const address: UnitAddress = {
            kind,
            sheetId,
            seqId,
            objectKey,
            propEncoded,
          }
          put(side, {
            address,
            value: {trackId: b[side]!.trackId, data: b[side]!.data},
          })
        }
      }

      // Clips Studio made: in `trackData` only.
      const clips = {
        base: seq('base') && unlinkedClips(seq('base')!),
        theirs: seq('theirs') && unlinkedClips(seq('theirs')!),
        mine: seq('mine') && unlinkedClips(seq('mine')!),
      }
      const clipObjects = new Set(
        sides.flatMap((side) => [...(clips[side]?.keys() ?? [])]),
      )
      for (const objectKey of clipObjects) {
        const of = (side: (typeof sides)[number]) =>
          clips[side]?.get(objectKey) ?? []
        const ids = (side: (typeof sides)[number]) =>
          new Set(of(side).map((c) => c.trackId))
        const inBase = ids('base')
        const inTheirs = ids('theirs')
        const inMine = ids('mine')
        // Clips both sides added get different track ids: pair them, or
        // applying both would leave two clips.
        const canonicalOfMine = new Map<string, string>()
        const isNew = (c: Clip, other: Set<string>) =>
          !inBase.has(c.trackId) && !other.has(c.trackId)
        const newMine = of('mine').filter((c) => isNew(c, inTheirs))
        for (const t of of('theirs').filter((c) => isNew(c, inMine))) {
          const m = newMine.find(
            (c) =>
              !canonicalOfMine.has(c.trackId) && isSameNewClip(t.data, c.data),
          )
          if (m) canonicalOfMine.set(m.trackId, t.trackId)
        }
        const canonical = (side: (typeof sides)[number], c: Clip) =>
          (side === 'mine' && canonicalOfMine.get(c.trackId)) || c.trackId
        const aliases = new Map<string, Set<string>>()
        for (const side of sides)
          for (const c of of(side)) {
            const id = canonical(side, c)
            aliases.set(id, (aliases.get(id) ?? new Set()).add(c.trackId))
          }
        for (const side of sides)
          for (const c of of(side)) {
            const trackId = canonical(side, c)
            const address: UnitAddress = {
              kind: 'clip',
              sheetId,
              seqId,
              objectKey,
              trackId,
              aliases: [...aliases.get(trackId)!],
            }
            put(side, {address, value: {trackId: c.trackId, data: c.data}})
          }
      }
    }
  }
  splitPaths(all)
  return all
}

function mergePath(a: UnitAddress): MergePath {
  switch (a.kind) {
    case 'static':
      return {
        sheetId: a.sheetId,
        variant: a.variant ?? DEFAULT,
        objectKey: a.objectKey,
        prop: a.leaf,
      }
    case 'pathPart':
      return {
        sheetId: a.sheetId,
        variant: a.variant ?? DEFAULT,
        objectKey: a.objectKey,
        prop: [
          ...a.leaf,
          a.part.list === 'points'
            ? `point ${a.part.index + 1}`
            : a.part.list === 'look'
              ? `look key ${a.part.index + 1}`
              : a.part.id,
        ],
      }
    case 'sequenceLength':
      return {sheetId: a.sheetId, variant: a.seqId}
    case 'track':
    case 'gsapClip':
    case 'unsequenced':
      return {
        sheetId: a.sheetId,
        variant: a.seqId,
        objectKey: a.objectKey,
        prop: decodePropPath(a.propEncoded),
      }
    case 'clip':
      return {
        sheetId: a.sheetId,
        variant: a.seqId,
        objectKey: a.objectKey,
        clipId: a.trackId,
      }
    case 'keyframe':
      return {
        sheetId: a.sheetId,
        variant: a.seqId,
        objectKey: a.objectKey,
        prop: decodePropPath(a.propEncoded),
        keyframeId: a.keyframeId,
      }
    case 'object':
      return {sheetId: a.sheetId, variant: a.variant, objectKey: a.objectKey}
    case 'created':
      return {sheetId: a.sheetId, objectKey: a.objectKey}
    case 'other':
      return {sheetId: a.sheetId, field: a.field}
  }
}

/** The clip of a `clip` unit's value; its track id differs per side when both added it. */
const clipOf = (v: unknown) => (isObject(v) ? v.data : v)

/** Compare track units by what they animate, not by their ids alone. */
const unitValueEqual = (a: unknown, b: unknown) => jsonEqual(a, b)

// ---------------------------------------------------------------------------
// diff3

/** Plans the merge of `theirs` into `mine`, from their common `base`. */
export function diff3(
  base: OnDiskState,
  theirs: OnDiskState,
  mine: OnDiskState,
): MergePlan {
  const units = collectUnits({
    base: normalizeState(base),
    theirs: normalizeState(theirs),
    mine: normalizeState(mine),
  })

  const changes: MergeChange[] = []
  let autoMerged = 0
  let conflicts = 0

  for (const [id, u] of units) {
    const address = (u.base ?? u.theirs ?? u.mine)!.address
    const vBase = u.base?.value
    const vTheirs = u.theirs?.value
    const vMine = u.mine?.value
    const equal =
      address.kind === 'clip'
        ? (a: unknown, b: unknown) => unitValueEqual(clipOf(a), clipOf(b))
        : unitValueEqual
    const theirsChanged = !equal(vBase, vTheirs)
    const mineChanged = !equal(vBase, vMine)
    if (!theirsChanged && !mineChanged) continue

    let side: MergeSide
    if (theirsChanged && mineChanged)
      side = equal(vTheirs, vMine) ? 'same' : 'conflict'
    else side = theirsChanged ? 'theirs' : 'mine'

    const changed = side === 'mine' ? vMine : vTheirs
    const op: MergeChange['op'] =
      vBase === undefined ? 'add' : changed === undefined ? 'remove' : 'modify'

    // Kind as the sides see it: a gsap/track unit's kind can differ per side.
    let kind: MergeKind =
      address.kind === 'unsequenced'
        ? 'track'
        : address.kind === 'clip'
          ? 'gsapClip'
          : address.kind === 'pathPart'
            ? 'static'
            : address.kind
    if (address.kind === 'gsapClip' || address.kind === 'track') {
      const kinds = [u.base, u.theirs, u.mine]
        .filter(Boolean)
        .map((x) => x!.address.kind)
      kind = kinds.every((k) => k === 'gsapClip') ? 'gsapClip' : 'track'
    }

    const change: MergeChange = {
      id,
      path: mergePath(address),
      kind,
      op,
      side,
      pick: side === 'conflict' ? null : side === 'mine' ? 'mine' : 'theirs',
    }
    if (u.base) change.base = clone(vBase)
    if (u.theirs) change.theirs = clone(vTheirs)
    if (u.mine) change.mine = clone(vMine)
    changes.push(change)
    if (side === 'conflict') conflicts++
    else autoMerged++
  }

  changes.sort(compareChanges)
  return {changes, autoMerged, conflicts}
}

const KIND_ORDER: MergeKind[] = [
  'other',
  'created',
  'object',
  'static',
  'sequenceLength',
  'track',
  'gsapClip',
  'keyframe',
]

/** Sheet, then object, then prop, then kind; keyframes by position. */
function compareChanges(a: MergeChange, b: MergeChange): number {
  const key = (c: MergeChange) => [
    c.path.sheetId,
    c.path.objectKey ?? '',
    JSON.stringify(c.path.prop ?? []),
    String(KIND_ORDER.indexOf(c.kind)).padStart(2, '0'),
    c.path.variant ?? '',
    c.path.clipId ?? '',
  ]
  const ka = key(a)
  const kb = key(b)
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1
  }
  const pos = (c: MergeChange) => {
    const kf = (c.theirs ?? c.mine ?? c.base) as {position?: number} | undefined
    return typeof kf?.position === 'number' ? kf.position : 0
  }
  return pos(a) - pos(b)
}

// ---------------------------------------------------------------------------
// Picks

/** Sets every change's pick (conflicts included) to `pick`. */
export function pickAll(plan: MergePlan, pick: MergePick): MergePlan {
  return {...plan, changes: plan.changes.map((c) => ({...c, pick}))}
}

/** Back to the automatic picks: changed side for the rest, unresolved conflicts. */
export function resetPicks(plan: MergePlan): MergePlan {
  return {
    ...plan,
    changes: plan.changes.map((c) => ({
      ...c,
      pick:
        c.side === 'conflict' ? null : c.side === 'mine' ? 'mine' : 'theirs',
    })),
  }
}

export function setPick(
  plan: MergePlan,
  changeId: string,
  pick: MergePick | null,
): MergePlan {
  return {
    ...plan,
    changes: plan.changes.map((c) => (c.id === changeId ? {...c, pick} : c)),
  }
}

export function unresolvedCount(plan: MergePlan): number {
  return plan.changes.filter((c) => c.pick === null).length
}

// ---------------------------------------------------------------------------
// applyMerge

function ensure(obj: Json, key: string): Json {
  if (!isObject(obj[key])) obj[key] = {}
  return obj[key] as Json
}

/** Deletes `keys` from `root`, then removes containers left empty, down to `stopAt` keys deep. */
function deleteIn(root: Json, keys: string[], stopAt: number) {
  const chain: Json[] = [root]
  for (let i = 0; i < keys.length - 1; i++) {
    const next = chain[i][keys[i]]
    if (!isObject(next)) return
    chain.push(next)
  }
  delete chain[keys.length - 1][keys[keys.length - 1]]
  for (let i = keys.length - 1; i > stopAt; i--) {
    if (Object.keys(chain[i]).length > 0) break
    delete chain[i - 1][keys[i - 1]]
  }
}

function setIn(root: Json, keys: string[], value: unknown) {
  let obj = root
  for (let i = 0; i < keys.length - 1; i++) obj = ensure(obj, keys[i])
  obj[keys[keys.length - 1]] = clone(value)
}

/** The sequence in `result`, created with `template`'s settings if missing. */
function ensureSequence(
  result: Json,
  sheetId: string,
  seqId: string,
  template: Json | undefined,
): Json {
  const sheet = ensure(ensure(result, 'sheetsById'), sheetId)
  const byId = ensure(sheet, 'sequencesById')
  if (!isObject(byId[seqId])) {
    byId[seqId] = {
      type: 'PositionalSequence',
      length: typeof template?.length === 'number' ? template.length : 10,
      subUnitsPerUnit:
        typeof template?.subUnitsPerUnit === 'number'
          ? template.subUnitsPerUnit
          : 30,
      tracksByObject: {},
    }
  }
  return byId[seqId] as Json
}

function sequenceOf(
  state: OnDiskState,
  sheetId: string,
  seqId: string,
): Json | undefined {
  const sheet = (state.sheetsById as unknown as Record<string, Json>)[sheetId]
  const seq =
    sheet && isObject(sheet.sequencesById) && sheet.sequencesById[seqId]
  return isObject(seq) ? seq : undefined
}

const keysOfStatic = ({
  sheetId,
  variant,
  objectKey,
  leaf,
}: {
  sheetId: string
  variant?: string
  objectKey: string
  leaf: string[]
}) => [
  'sheetsById',
  sheetId,
  ...(variant ? ['staticOverridesByVariant', variant] : ['staticOverrides']),
  'byObject',
  objectKey,
  ...leaf,
]

/** Writes one point, look key or setting into the path that `result` has. */
function writePathPart(
  result: Json,
  address: Extract<UnitAddress, {kind: 'pathPart'}>,
  value: unknown,
  source: OnDiskState,
) {
  const pathIn = (state: unknown) =>
    keysOfStatic(address).reduce<unknown>(
      (v, key) => (isObject(v) ? v[key] : undefined),
      state,
    ) as (PathValue & Json) | undefined
  const path = pathIn(result)
  if (!path) return
  const {list: name, id} = address.part
  if (name === 'settings') {
    path[id] = clone(value)
    return
  }
  const list = path[name] as Array<{id: string}>
  ;(path as Json)[name] =
    value === undefined
      ? list.filter((item) => item.id !== id)
      : placeLike(
          list,
          clone(value) as {id: string},
          (pathIn(source)?.[name] ?? []) as Array<{id: string}>,
        )
}

function writeUnit(
  result: Json,
  address: UnitAddress,
  value: unknown,
  source: OnDiskState,
) {
  const exists = value !== undefined
  switch (address.kind) {
    case 'static': {
      const keys = keysOfStatic(address)
      // setIn turns a plain value on the way into an object, when one side
      // made a leaf into a compound value.
      if (exists) setIn(result, keys, value)
      // Not further up than the objects
      else deleteIn(result, keys, keys.length - address.leaf.length - 1)
      return
    }
    case 'pathPart':
      writePathPart(result, address, value, source)
      return
    case 'sequenceLength': {
      if (exists) {
        const seq = ensureSequence(
          result,
          address.sheetId,
          address.seqId,
          sequenceOf(source, address.sheetId, address.seqId),
        )
        const v = value as {length?: number; subUnitsPerUnit?: number}
        seq.length = v.length
        seq.subUnitsPerUnit = v.subUnitsPerUnit
      } else {
        deleteIn(
          result,
          ['sheetsById', address.sheetId, 'sequencesById', address.seqId],
          2,
        )
      }
      return
    }
    case 'unsequenced': {
      const seq = ensureSequence(
        result,
        address.sheetId,
        address.seqId,
        sequenceOf(source, address.sheetId, address.seqId),
      )
      const tracks = ensure(ensure(seq, 'tracksByObject'), address.objectKey)
      const list = Array.isArray(tracks.unsequencedPropPaths)
        ? (tracks.unsequencedPropPaths as string[]).filter(
            (p) => p !== address.propEncoded,
          )
        : []
      if (exists) list.push(address.propEncoded)
      if (list.length) tracks.unsequencedPropPaths = list
      else delete tracks.unsequencedPropPaths
      return
    }
    case 'track':
    case 'gsapClip': {
      const seq = ensureSequence(
        result,
        address.sheetId,
        address.seqId,
        sequenceOf(source, address.sheetId, address.seqId),
      )
      const tracks = ensure(ensure(seq, 'tracksByObject'), address.objectKey)
      const byProp = ensure(tracks, 'trackIdByPropPath')
      const data = ensure(tracks, 'trackData')
      const oldId = byProp[address.propEncoded]
      if (typeof oldId === 'string') {
        delete byProp[address.propEncoded]
        // Drop the old track's data unless another prop still uses it.
        if (!Object.values(byProp).includes(oldId)) delete data[oldId]
      }
      if (exists) {
        const v = value as {trackId: string; data: unknown}
        byProp[address.propEncoded] = v.trackId
        if (v.data !== undefined) data[v.trackId] = clone(v.data)
      }
      return
    }
    case 'clip': {
      const seq = exists
        ? ensureSequence(
            result,
            address.sheetId,
            address.seqId,
            sequenceOf(source, address.sheetId, address.seqId),
          )
        : sequenceOf(
            result as unknown as OnDiskState,
            address.sheetId,
            address.seqId,
          )
      const tracks =
        seq && isObject(seq.tracksByObject)
          ? seq.tracksByObject[address.objectKey]
          : undefined
      if (!exists && !(isObject(tracks) && isObject(tracks.trackData))) return
      const target = exists
        ? ensure(ensure(seq!, 'tracksByObject'), address.objectKey)
        : (tracks as Json)
      const linked = new Set(
        isObject(target.trackIdByPropPath)
          ? Object.values(target.trackIdByPropPath)
          : [],
      )
      const data = ensure(target, 'trackData')
      // The clip under every id the sides gave it, so it ends up once.
      for (const id of address.aliases) if (!linked.has(id)) delete data[id]
      if (exists) {
        ensure(target, 'trackIdByPropPath')
        const v = value as {trackId: string; data: unknown}
        data[v.trackId] = clone(v.data)
      }
      return
    }
    case 'keyframe': {
      const seq = ensureSequence(
        result,
        address.sheetId,
        address.seqId,
        sequenceOf(source, address.sheetId, address.seqId),
      )
      const tracks = ensure(ensure(seq, 'tracksByObject'), address.objectKey)
      const byProp = ensure(tracks, 'trackIdByPropPath')
      byProp[address.propEncoded] = address.trackId
      const data = ensure(tracks, 'trackData')
      const track = isObject(data[address.trackId])
        ? (data[address.trackId] as Json)
        : (data[address.trackId] = {type: 'BasicKeyframedTrack', keyframes: []})
      const keyframes = (
        Array.isArray(track.keyframes) ? track.keyframes : []
      ).filter((k) => !(isObject(k) && k.id === address.keyframeId)) as Json[]
      if (exists) keyframes.push(clone(value) as Json)
      keyframes.sort((a, b) => (a.position as number) - (b.position as number))
      track.keyframes = keyframes
      return
    }
    case 'object': {
      const sheet = ensure(ensure(result, 'sheetsById'), address.sheetId)
      const overrides = ensure(sheet, 'variantObjectOverrides')
      const list = (
        Array.isArray(overrides[address.variant])
          ? (overrides[address.variant] as string[])
          : []
      ).filter((k) => k !== address.objectKey)
      if (exists) list.push(address.objectKey)
      overrides[address.variant] = list
      return
    }
    case 'created': {
      const sheet = ensure(ensure(result, 'sheetsById'), address.sheetId)
      writeObjectInSheetState(
        sheet,
        address.objectKey,
        value as ObjectInSheetState | undefined,
      )
      return
    }
    case 'other': {
      const sheet = ensure(ensure(result, 'sheetsById'), address.sheetId)
      if (exists) sheet[address.field] = clone(value)
      else delete sheet[address.field]
      return
    }
  }
}

/** Unit addresses by id, rebuilt from the states (the plan only keeps ids). */
function addressesById(
  base: OnDiskState,
  theirs: OnDiskState,
  mine: OnDiskState,
): Map<string, Sides<Unit>> {
  return collectUnits({base, theirs, mine})
}

/**
 * The merged state: `mine` with each change's picked value written in.
 * Throws if a conflict is still unresolved.
 *
 * `revisionHistory` becomes `[newRevision, mine[0], theirs[0], ...rest of mine]`,
 * so the remote version counts as an ancestor of the result.
 */
export function applyMerge(
  plan: MergePlan,
  base: OnDiskState,
  theirs: OnDiskState,
  mine: OnDiskState,
  newRevision: string,
): OnDiskState {
  if (unresolvedCount(plan) > 0)
    throw new Error('Resolve every conflict before applying the merge.')
  const nBase = normalizeState(base)
  const nTheirs = normalizeState(theirs)
  const nMine = normalizeState(mine)
  const units = addressesById(nBase, nTheirs, nMine)
  const result = clone(nMine) as unknown as Json
  const sources = {base: nBase, theirs: nTheirs, mine: nMine}

  const writes: Array<{
    address: UnitAddress
    value: unknown
    source: OnDiskState
    order: number
  }> = []
  for (const change of plan.changes) {
    if (change.pick === 'mine' || change.pick === null) continue
    const u = units.get(change.id)
    if (!u) continue
    const picked = u[change.pick]
    const address = (picked ?? u.mine ?? u.theirs ?? u.base)!.address
    writes.push({
      address,
      value: picked?.value,
      source: sources[change.pick],
      // Removals first (a leaf may become an object), then sets, then
      // keyframes (so they land in tracks written just before).
      order:
        address.kind === 'keyframe' ? 2 : picked?.value === undefined ? 0 : 1,
    })
  }
  writes.sort((a, b) => a.order - b.order)
  for (const w of writes) writeUnit(result, w.address, w.value, w.source)

  const mineHistory = mine.revisionHistory ?? []
  const history = [newRevision, ...mineHistory.slice(0, 1)]
  const theirsHead = theirs.revisionHistory?.[0]
  if (theirsHead) history.push(theirsHead)
  for (const r of mineHistory.slice(1)) history.push(r)
  const seen = new Set<string>()
  ;(result as {revisionHistory: string[]}).revisionHistory = history.filter(
    (r) => !seen.has(r) && !!seen.add(r),
  )
  return result as unknown as OnDiskState
}
