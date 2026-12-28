/**
 * Carries a change made on one version of Studio's historic state over to
 * another version of it. While an agent's edits are being previewed there are
 * two: the person's own state and the previewed one they see and edit, and an
 * edit to the second also has to land on the first.
 *
 * Changes are carried over in small pieces: one field of one keyframe, one
 * leaf of a static override, one name in a list of names. Tracks are matched by the prop they animate, and
 * keyframes by id. Pure apart from `env`, and it returns the same reference
 * when nothing changes.
 */
import type {StudioHistoricState} from '@unseenco/backstage/studio/store/types'
import {
  DEFAULT_SEQUENCE_VARIANT,
  defaultEmptySequence,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {
  BasicKeyframedTrack,
  GsapClipTrack,
  HistoricPositionalSequence,
  Keyframe,
  SheetState_Historic,
  TrackData,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  isColourValue,
  jsonEqual,
  unlinkedClipsOf,
} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {applyPathChanges} from '@unseenco/backstage-shared/paths/mergePaths'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {generateKeyframeId} from '@unseenco/backstage-shared/utils/ids'

type Json = Record<string, unknown>

/** What the state alone doesn't say. */
export type ApplyChangesEnv = {
  /** Where the playhead of the sheet is, on the grid. */
  playheadOf?: (projectId: string, sheetId: string) => number | undefined
  /** The prop's default value, from its config. */
  defaultOf?: (
    projectId: string,
    sheetId: string,
    objectKey: string,
    path: string[],
  ) => unknown
}

const EPS = 1e-6

/** A record that merges key by key; colours are single values, and paths merge by point. */
const isRecord = (v: unknown): v is Json =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  !isColourValue(v) &&
  !isPathValue(v)

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** A list that says which names are in it, such as blocked prop paths. */
const isNameList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((item) => typeof item === 'string')

/** Adds and removes in `onto` what the change added and removed. */
function mergeNames(base: string[], next: string[], onto: string[]): string[] {
  const kept = onto.filter((n) => next.includes(n) || !base.includes(n))
  const added = next.filter((n) => !base.includes(n) && !kept.includes(n))
  if (added.length === 0 && kept.length === onto.length) return onto
  // New revisions go in front, everything else at the end.
  return next[0] === added[0] ? [...added, ...kept] : [...kept, ...added]
}

type Merge = (key: string, base: any, next: any, onto: any) => unknown

/** Merges two records key by key with `merge`, for the keys that changed. */
function mergeKeys(base: Json, next: Json, onto: Json, merge: Merge): Json {
  let out = onto
  const write = () => (out === onto ? (out = {...onto}) : out)
  for (const key of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (base[key] === next[key]) continue
    if (next[key] === undefined) {
      if (!has(out, key)) continue
      const left =
        isNameList(base[key]) && isNameList(onto[key])
          ? mergeNames(base[key] as string[], [], onto[key] as string[])
          : []
      if (left.length > 0) write()[key] = left
      else delete write()[key]
      continue
    }
    const merged = merge(key, base[key], next[key], onto[key])
    if (merged !== onto[key]) write()[key] = merged
  }
  return out
}

const mergeValue: Merge = (_key, base, next, onto) => {
  if (base === next || jsonEqual(base, next)) return onto
  if (isRecord(next) && (isRecord(base) || isRecord(onto))) {
    return mergeKeys(
      isRecord(base) ? base : {},
      next,
      isRecord(onto) ? onto : {},
      mergeValue,
    )
  }
  if (isPathValue(base) && isPathValue(next) && isPathValue(onto)) {
    return applyPathChanges(base, next, onto)
  }
  const [b, o] = [base ?? [], onto ?? []]
  if (isNameList(next) && isNameList(b) && isNameList(o)) {
    return mergeNames(b, next, o)
  }
  return jsonEqual(onto, next) ? onto : next
}

/** Applies the changes from `base` to `next` to `onto`; they win over what's there. */
export function applyChanges(
  base: StudioHistoricState,
  next: StudioHistoricState,
  onto: StudioHistoricState,
  env: ApplyChangesEnv = {},
): StudioHistoricState {
  if (base === onto) return next
  return mergeKeys(
    base as unknown as Json,
    next as unknown as Json,
    onto as unknown as Json,
    (key, b, n, o) =>
      key === 'coreByProject'
        ? mergeKeys(b, n, o, (projectId, pb, pn, po) =>
            pb && po
              ? mergeKeys(pb, pn, po, (field, fb, fn, fo) =>
                  field === 'sheetsById'
                    ? mergeKeys(fb, fn, fo, (sheetId, sb, sn, so) =>
                        mergeSheet(projectId, sheetId, sb, sn, so, env),
                      )
                    : mergeValue(field, fb, fn, fo),
                )
              : pn,
          )
        : mergeValue(key, b, n, o),
  ) as unknown as StudioHistoricState
}

// --- Sheets -----------------------------------------------------------------

const emptySheet = (): SheetState_Historic => ({
  staticOverrides: {byObject: {}},
})

/** The sheet's sequences by variant, wherever it keeps them. */
function sequencesOf(
  s: SheetState_Historic,
): Record<string, HistoricPositionalSequence> {
  return {
    ...(s.sequence ? {[DEFAULT_SEQUENCE_VARIANT]: s.sequence} : {}),
    ...(s.sequencesById as Record<string, HistoricPositionalSequence>),
  }
}

function mergeSheet(
  projectId: string,
  sheetId: string,
  base: SheetState_Historic = emptySheet(),
  next: SheetState_Historic,
  onto: SheetState_Historic = emptySheet(),
  env: ApplyChangesEnv,
): SheetState_Historic {
  const withoutSequences = (s: SheetState_Historic) => {
    const {sequence, sequencesById, ...rest} = s
    return rest as Json
  }
  const ontoRest = withoutSequences(onto)
  const rest = keepVariantEdits(
    base,
    next,
    mergeKeys(
      withoutSequences(base),
      withoutSequences(next),
      ontoRest,
      mergeValue,
    ),
  )
  const ontoSequences = sequencesOf(onto)
  let sequences = mergeKeys(
    sequencesOf(base),
    sequencesOf(next),
    ontoSequences,
    (_variant, b, n, o) => mergeSequence(b, n, o),
  ) as Record<string, HistoricPositionalSequence>
  sequences = keepStaticEdits(projectId, sheetId, base, next, sequences, env)

  if (rest === ontoRest && sequences === ontoSequences) return onto
  const out = {...rest} as unknown as SheetState_Historic
  if (sequences !== ontoSequences) out.sequencesById = sequences
  else {
    if (onto.sequence) out.sequence = onto.sequence
    if (onto.sequencesById) out.sequencesById = onto.sequencesById
  }
  return out
}

/**
 * A variant uses its own static values for an object only when the object is in
 * its list. What the change set there would be lost in a target where it isn't,
 * so put it in the list, as it is where the change was made.
 */
function keepVariantEdits(
  base: SheetState_Historic,
  next: SheetState_Historic,
  onto: Json,
): Json {
  const listed = next.variantObjectOverrides as
    Record<string, string[]> | undefined
  let out = onto
  for (const variant of Object.keys(listed ?? {})) {
    const before = [
      overridesOf(base, variant),
      sequencesOf(base)[variant]?.tracksByObject as Json | undefined,
    ]
    const after = [
      overridesOf(next, variant),
      sequencesOf(next)[variant]?.tracksByObject as Json | undefined,
    ]
    const lists = (out.variantObjectOverrides ?? {}) as Record<string, string[]>
    const inTarget = lists[variant] ?? []
    const missing = listed![variant].filter(
      (obj) =>
        !inTarget.includes(obj) &&
        after.some(
          (a, i) =>
            a?.[obj] !== undefined && !jsonEqual(before[i]?.[obj], a[obj]),
        ),
    )
    if (missing.length === 0) continue
    out = {
      ...out,
      variantObjectOverrides: {...lists, [variant]: [...inTarget, ...missing]},
    }
  }
  return out
}

/** State files can lack them, whatever the type says. */
function overridesOf(s: Partial<SheetState_Historic>, variant: string): Json {
  const overrides =
    variant === DEFAULT_SEQUENCE_VARIANT
      ? s.staticOverrides
      : s.staticOverridesByVariant?.[variant]
  return (overrides?.byObject ?? {}) as Json
}

/** The track that animates a prop in a variant: its own, or the default's. */
function trackInVariant(
  sequences: Record<string, HistoricPositionalSequence>,
  variant: string,
  obj: string,
  encoded: string,
) {
  const tracksIn = (v: string) =>
    sequences[v]?.tracksByObject[obj as never] as ObjectTracks | undefined
  const own = tracksIn(variant)
  if (own?.unsequencedPropPaths?.includes(encoded as never)) return undefined
  return (
    trackAt(own, encoded) ??
    trackAt(tracksIn(DEFAULT_SEQUENCE_VARIANT), encoded)
  )
}

/**
 * A static value set on a prop that is animated in the target would be hidden
 * by the animation. It becomes a keyframe at the playhead instead, as it would
 * have if the prop had been edited there.
 */
function keepStaticEdits(
  projectId: string,
  sheetId: string,
  base: SheetState_Historic,
  next: SheetState_Historic,
  sequences: Record<string, HistoricPositionalSequence>,
  env: ApplyChangesEnv,
): Record<string, HistoricPositionalSequence> {
  let out = sequences
  for (const variant of new Set([
    DEFAULT_SEQUENCE_VARIANT,
    ...Object.keys(base.staticOverridesByVariant ?? {}),
    ...Object.keys(next.staticOverridesByVariant ?? {}),
  ])) {
    const before = overridesOf(base, variant)
    const after = overridesOf(next, variant)
    if (before === after) continue

    const isAnimated = (s: SheetState_Historic, obj: string, encoded: string) =>
      trackInVariant(sequencesOf(s), variant, obj, encoded) !== undefined

    const visit = (obj: string, path: string[], b: unknown, n: unknown) => {
      if (b === n || jsonEqual(b, n)) return
      if (isRecord(b) || isRecord(n)) {
        const rb = isRecord(b) ? b : {}
        const rn = isRecord(n) ? n : {}
        for (const k of new Set([...Object.keys(rb), ...Object.keys(rn)])) {
          visit(obj, [...path, k], rb[k], rn[k])
        }
        return
      }
      const encoded = encodePathToProp(path)
      // An animation that the change itself added or removed is dealt with.
      if (isAnimated(base, obj, encoded) || isAnimated(next, obj, encoded)) {
        return
      }
      const at = trackInVariant(out, variant, obj, encoded)
      if (at?.track.type !== 'BasicKeyframedTrack') return
      const value = n ?? env.defaultOf?.(projectId, sheetId, obj, path)
      const position = env.playheadOf?.(projectId, sheetId)
      if (value === undefined || position === undefined) return
      const sequence = out[variant] ?? defaultEmptySequence()
      const tracks = (sequence.tracksByObject[obj as never] ??
        emptyTracks()) as ObjectTracks
      out = {
        ...out,
        [variant]: {
          ...sequence,
          tracksByObject: {
            ...sequence.tracksByObject,
            [obj]: {
              ...tracks,
              trackIdByPropPath: {
                ...tracks.trackIdByPropPath,
                [encoded]: at.id,
              },
              trackData: {
                ...tracks.trackData,
                [at.id]: setValueAt(at.track, position, value as never),
              },
            },
          },
        },
      }
    }
    for (const obj of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      visit(obj, [], before[obj], after[obj])
    }
  }
  return out
}

function setValueAt(
  track: BasicKeyframedTrack,
  position: number,
  value: Keyframe['value'],
): BasicKeyframedTrack {
  const {keyframes} = track
  const at = keyframes.findIndex((k) => Math.abs(k.position - position) < EPS)
  if (at !== -1) {
    return {
      ...track,
      keyframes: keyframes.map((k, i) => (i === at ? {...k, value} : k)),
    }
  }
  const left = [...keyframes].reverse().find((k) => k.position < position)
  const added: Keyframe = {
    id: generateKeyframeId(),
    position,
    value,
    handles: [0.5, 1, 0.5, 0],
    connectedRight: left?.connectedRight ?? true,
    type: 'bezier',
  }
  return {...track, keyframes: byPosition([...keyframes, added])}
}

// --- Sequences --------------------------------------------------------------

type ObjectTracks = NonNullable<
  HistoricPositionalSequence['tracksByObject'][never]
>

const emptyTracks = (): ObjectTracks => ({trackIdByPropPath: {}, trackData: {}})

const byPosition = (kfs: Keyframe[]) =>
  kfs.sort((a, b) => a.position - b.position)

function trackAt(
  tracks: ObjectTracks | undefined,
  encodedPath: string,
): {id: string; track: TrackData} | undefined {
  const id = tracks?.trackIdByPropPath[encodedPath as never] as
    string | undefined
  const track = id === undefined ? undefined : tracks!.trackData[id as never]
  return track ? {id: id!, track} : undefined
}

function mergeSequence(
  base: HistoricPositionalSequence | undefined,
  next: HistoricPositionalSequence,
  onto: HistoricPositionalSequence | undefined,
): HistoricPositionalSequence {
  if (!base && !onto) return next
  const from = base ?? {...next, tracksByObject: {}}
  const target = onto ?? defaultEmptySequence()
  /** Where the last changed keyframe is. */
  let reach = 0
  const merged = mergeKeys(
    from as unknown as Json,
    next as unknown as Json,
    target as unknown as Json,
    (key, b, n, o) =>
      key === 'tracksByObject'
        ? mergeKeys(b, n, o, (_obj, tb, tn, to) =>
            mergeObjectTracks(tb, tn, to, (t) => (reach = Math.max(reach, t))),
          )
        : mergeValue(key, b, n, o),
  ) as unknown as HistoricPositionalSequence

  // A keyframe placed on a longer previewed sequence must stay reachable.
  const needed = Math.min(Math.ceil(reach * 100 - EPS) / 100, next.length)
  return needed > merged.length ? {...merged, length: needed} : merged
}

function mergeObjectTracks(
  base: ObjectTracks = emptyTracks(),
  next: ObjectTracks,
  onto: ObjectTracks = emptyTracks(),
  onKeyframe: (position: number) => void,
): ObjectTracks {
  const {trackIdByPropPath: _ids, trackData: _data, ...ontoRest} = onto
  const rest = (t: ObjectTracks) => {
    const {trackIdByPropPath, trackData, ...others} = t
    return others as Json
  }
  const others = mergeKeys(rest(base), rest(next), ontoRest as Json, mergeValue)

  const ids: Record<string, string> = {...onto.trackIdByPropPath} as never
  const data: Record<string, TrackData> = {...onto.trackData} as never
  let changed = others !== ontoRest
  for (const path of new Set([
    ...Object.keys(base.trackIdByPropPath),
    ...Object.keys(next.trackIdByPropPath),
  ])) {
    const b = trackAt(base, path)
    const n = trackAt(next, path)
    const o = trackAt(onto, path)
    if (b?.track === n?.track) continue
    if (!n) {
      if (!o) continue
      delete ids[path]
      delete data[o.id]
      changed = true
      continue
    }
    const merged = mergeTrack(b?.track, n.track, o?.track, onKeyframe)
    if (merged === undefined || merged === o?.track) continue
    const id = o?.id ?? n.id
    ids[path] = id
    data[id] = merged
    changed = true
  }
  // Clips that no prop path links to: matched by track id.
  const clips = (t: ObjectTracks) =>
    new Map(unlinkedClipsOf(t).map((c) => [c.trackId, c.data as TrackData]))
  const [clipsBefore, clipsAfter, clipsOnto] = [base, next, onto].map(clips)
  for (const id of new Set([...clipsBefore.keys(), ...clipsAfter.keys()])) {
    const b = clipsBefore.get(id)
    const n = clipsAfter.get(id)
    const o = clipsOnto.get(id)
    if (jsonEqual(b, n)) continue
    if (!n) {
      if (o) {
        delete data[id]
        changed = true
      }
      continue
    }
    const merged = mergeTrack(b, n, o, onKeyframe)
    if (merged === undefined || merged === o) continue
    const {start, duration} = merged as Partial<GsapClipTrack>
    if (typeof start === 'number' && typeof duration === 'number')
      onKeyframe(start + duration)
    data[id] = merged
    changed = true
  }
  if (!changed) return onto
  return {
    ...others,
    trackIdByPropPath: ids,
    trackData: data,
  } as unknown as ObjectTracks
}

/** Undefined when there is nothing to keep and no track to keep it on. */
function mergeTrack(
  base: TrackData | undefined,
  next: TrackData,
  onto: TrackData | undefined,
  onKeyframe: (position: number) => void,
): TrackData | undefined {
  if (jsonEqual(base, next)) return onto
  if (next.type !== 'BasicKeyframedTrack') {
    return base?.type === next.type && onto?.type === next.type
      ? (mergeValue('', base, next, onto) as TrackData)
      : next
  }
  const from = base?.type === next.type ? base : {...next, keyframes: []}
  const target = onto?.type === next.type ? onto : undefined
  const keyframes = mergeKeyframes(
    from.keyframes,
    next.keyframes,
    target?.keyframes ?? [],
    onKeyframe,
  )
  if (!target) {
    // The track only exists where the change was made: bring over the
    // keyframes the change touched, if any. A track just added comes whole.
    return keyframes.length > 0 || !base ? {...next, keyframes} : undefined
  }
  const {keyframes: _b, ...restB} = from
  const {keyframes: _n, ...restN} = next
  const {keyframes: _o, ...restO} = target
  const others = mergeKeys(restB, restN, restO, mergeValue)
  if (others === restO && keyframes === target.keyframes) return target
  return {...others, keyframes} as unknown as BasicKeyframedTrack
}

function mergeKeyframes(
  base: Keyframe[],
  next: Keyframe[],
  onto: Keyframe[],
  onKeyframe: (position: number) => void,
): Keyframe[] {
  const from = new Map(base.map((k) => [k.id, k]))
  const kept = new Set(next.map((k) => k.id))
  const out = new Map(onto.map((k) => [k.id, k]))
  const touched = new Set<Keyframe['id']>()
  let changed = false

  for (const k of base) {
    if (!kept.has(k.id) && out.delete(k.id)) changed = true
  }
  for (const k of next) {
    const before = from.get(k.id)
    if (before && jsonEqual(before, k)) continue
    const target = out.get(k.id)
    const merged = before && target ? mergeKeyframe(before, k, target) : k
    touched.add(k.id)
    onKeyframe(merged.position)
    if (merged === target) continue
    out.set(k.id, merged)
    changed = true
  }
  if (!changed) return onto

  // Two keyframes can't share a time: the changed one stays, as when one is
  // dropped on another in the timeline. The other may be one the agent had
  // removed, so not visible while the change was made.
  const list = [...out.values()]
  const taken = list.filter((k) => touched.has(k.id)).map((k) => k.position)
  return byPosition(
    list.filter(
      (k) =>
        touched.has(k.id) || !taken.some((t) => Math.abs(t - k.position) < EPS),
    ),
  )
}

function mergeKeyframe(base: Keyframe, next: Keyframe, onto: Keyframe) {
  return mergeKeys(base, next, onto, (key, b, n, o) => {
    // The two ends of a keyframe's handles belong to different tweens.
    if (key === 'handles' && Array.isArray(b) && Array.isArray(o)) {
      const handles = o.map((v, i) => (b[i] === n[i] ? v : n[i]))
      return jsonEqual(handles, o) ? o : handles
    }
    return jsonEqual(b, n) || jsonEqual(o, n) ? o : n
  }) as unknown as Keyframe
}
