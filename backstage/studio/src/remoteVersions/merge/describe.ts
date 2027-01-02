/**
 * Human-readable views of merge changes for the merge dialog: one-line
 * summaries for the table, and field and keyframe comparisons for the detail
 * pane. Pure functions, unit-tested.
 */
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  isGradientValue,
  toGradient,
} from '@unseenco/backstage-shared/gradients/gradient'
import type {Gradient} from '@unseenco/backstage-shared/gradients/gradient'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {ObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import type {MergeChange, MergePath} from './diff3'
import {isColourValue, jsonEqual, normalizeState} from './diff3'

export type MergeSideName = 'base' | 'theirs' | 'mine'
const MERGE_SIDES: MergeSideName[] = ['base', 'theirs', 'mine']

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json =>
  !!v && typeof v === 'object' && !Array.isArray(v)

export function formatNumber(n: number): string {
  return String(Math.round(n * 1000) / 1000)
}

export const formatTime = (t: number) => `${formatNumber(t)}s`

/** `#rrggbb` (or `#rrggbbaa` when not opaque), from 0–1 channels. */
export function colourToHex(c: {
  r: number
  g: number
  b: number
  a: number
}): string {
  const unit = c.r <= 1 && c.g <= 1 && c.b <= 1
  const to = (n: number, scale: boolean) =>
    Math.max(0, Math.min(255, Math.round(scale ? n * 255 : n)))
      .toString(16)
      .padStart(2, '0')
  const alpha = c.a >= 1 ? '' : to(c.a, true)
  return `#${to(c.r, unit)}${to(c.g, unit)}${to(c.b, unit)}${alpha}`
}

/** `5 points`, or `5 points, 2 look keys`. */
export function describePath({points, look}: PathValue): string {
  const keys = look.length
  return (
    `${points.length} points` +
    (keys ? `, ${keys} look ${keys === 1 ? 'key' : 'keys'}` : '')
  )
}

export const describeGradient = (stops: Gradient): string =>
  `${stops.length} colours`

/** The CSS background that shows a colour or a gradient; `undefined` for other values. */
export function cssOfValue(v: unknown): string | undefined {
  if (isColourValue(v)) return colourToHex(v)
  if (!isGradientValue(v)) return undefined
  return `linear-gradient(90deg, ${toGradient(v)})`
}

/** A short text for any value; colours as hex. */
export function formatValue(v: unknown): string {
  if (v === undefined) return '—'
  if (v === null) return 'null'
  if (typeof v === 'number') return formatNumber(v)
  if (typeof v === 'string') return JSON.stringify(v)
  if (typeof v === 'boolean') return String(v)
  if (isColourValue(v)) return colourToHex(v)
  if (isPathValue(v)) return describePath(v)
  if (isGradientValue(v)) return describeGradient(v)
  if (Array.isArray(v)) return `${v.length} items`
  if (isObject(v)) return `${Object.keys(v).length} fields`
  return String(v)
}

export type Keyframe = {
  id?: string
  position: number
  value: unknown
  connectedRight?: boolean
  type?: string
  handles?: unknown
  ease?: unknown
}

const isKeyframe = (v: unknown): v is Keyframe =>
  isObject(v) && typeof v.position === 'number' && 'value' in v

/** A track's keyframes, sorted by time (empty for other tracks). */
export function keyframesOf(v: unknown): Keyframe[] | undefined {
  if (isKeyframe(v)) return [v]
  // A `track` unit's value: the track's id and its data.
  if (isObject(v) && typeof v.trackId === 'string') return keyframesOf(v.data)
  if (isObject(v) && Array.isArray(v.keyframes)) {
    return (v.keyframes as unknown[])
      .filter(isKeyframe)
      .sort((a, b) => a.position - b.position)
  }
  return undefined
}

function summarizeKeyframes(kfs: Keyframe[]): string {
  if (kfs.length === 0) return 'no keyframes'
  if (kfs.length === 1)
    return `${formatValue(kfs[0].value)} at ${formatTime(kfs[0].position)}`
  return `${kfs.length} keyframes · ${formatTime(kfs[0].position)}–${formatTime(
    kfs[kfs.length - 1].position,
  )}`
}

/** One line for a table cell: what this side has for the change. */
export function summarizeSide(change: MergeChange, side: MergeSideName) {
  const v = change[side]
  if (v === undefined) {
    if (change.kind === 'object') return 'not in sequence'
    return change.kind === 'created' && change.base !== undefined
      ? 'deleted'
      : '—'
  }
  switch (change.kind) {
    case 'keyframe': {
      const kfs = keyframesOf(v)
      if (!kfs) return formatValue(v)
      const text = summarizeKeyframes(kfs)
      // Same value as published, but different easing or interpolation.
      const base = keyframesOf(change.base)?.[0]
      return side !== 'base' &&
        base &&
        jsonEqual(base.value, kfs[0].value) &&
        !jsonEqual(keyframeShape(base), keyframeShape(kfs[0]))
        ? `${text} · easing`
        : text
    }
    case 'track': {
      const kfs = keyframesOf(v)
      if (kfs) return summarizeKeyframes(kfs)
      const data = isObject(v) && isObject(v.data) ? v.data : v
      if (isObject(data) && nameOfClip(data) !== undefined)
        return summarizeClip(data)
      return formatValue(v)
    }
    case 'gsapClip': {
      const clip = clipData(v)
      return isObject(clip) ? summarizeClip(clip) : formatValue(v)
    }
    case 'sequenceLength': {
      if (!isObject(v)) return formatValue(v)
      const parts = []
      if (typeof v.length === 'number') parts.push(formatTime(v.length))
      if (typeof v.subUnitsPerUnit === 'number')
        parts.push(`${v.subUnitsPerUnit} fps`)
      return parts.join(' · ') || '—'
    }
    case 'object':
      return 'in sequence'
    case 'created': {
      const {created} = v as ObjectInSheetState
      if (!created) return 'values only'
      const edited =
        side !== 'base' &&
        change.base !== undefined &&
        !jsonEqual(v, change.base)
      return edited ? `${created.factory} · edited` : created.factory
    }
    default:
      return formatValue(v)
  }
}

/** A `gsapClip` change's value as the clip itself, without its track id. */
export function clipData(v: unknown): unknown {
  return isObject(v) && typeof v.trackId === 'string' && 'data' in v
    ? v.data
    : v
}

/** The animation a clip plays, or `Sheet / Object` for an animation clip. `undefined` when it isn't a clip. */
export function nameOfClip(clip: Json): string | undefined {
  if (typeof clip.gsapAnimationId === 'string') return clip.gsapAnimationId
  if (!isObject(clip.source)) return undefined
  const {sheetId, objectKey} = clip.source
  return isWholeSheetKey(String(objectKey))
    ? String(sheetId)
    : `${sheetId} / ${objectKey}`
}

/** Which animation a `gsapClip` change is about, for a label. */
export function clipName(change: MergeChange): string | undefined {
  for (const side of ['theirs', 'mine', 'base'] as const) {
    const clip = clipData(change[side])
    const name = isObject(clip) ? nameOfClip(clip) : undefined
    if (name !== undefined) return name
  }
  return undefined
}

/** What kind of clip a value (track data, or a `track` unit's `{trackId, data}`) is. */
function clipKind(v: unknown): 'gsap' | 'animejs' | 'animation' {
  const data = isObject(v) && isObject(v.data) ? v.data : v
  if (!isObject(data)) return 'gsap'
  if (data.type === 'SequenceClipTrack') return 'animation'
  return data.library === 'animejs' ? 'animejs' : 'gsap'
}

/** `GSAP clip`, `Anime.js clip` or `animation clip`, from whichever side of a change has the clip. */
export function clipKindLabel(change: MergeChange): string {
  const kinds = [change.theirs, change.mine, change.base].map(clipKind)
  if (kinds.includes('animation')) return 'animation clip'
  return kinds.includes('animejs') ? 'Anime.js clip' : 'GSAP clip'
}

export function summarizeClip(v: Json): string {
  const start = typeof v.start === 'number' ? formatTime(v.start) : '?'
  const duration =
    typeof v.duration === 'number' ? formatTime(v.duration) : undefined
  const noun = clipKind(v) === 'animejs' ? 'Anime.js clip' : 'clip'
  let text = duration
    ? `${noun} at ${start}, ${duration} long`
    : `${noun} at ${start}`
  if (typeof v.cycleDuration === 'number')
    text += ` · repeats every ${formatTime(v.cycleDuration)}`
  if (v.type === 'SequenceClipTrack') {
    if (typeof v.sourceStart === 'number' || typeof v.sourceEnd === 'number') {
      const from = formatNumber((v.sourceStart as number | undefined) ?? 0)
      const to =
        typeof v.sourceEnd === 'number' ? formatNumber(v.sourceEnd) : 'end'
      text += ` · plays ${from} to ${to}`
    }
    if (v.mode === 'add') text += ' · added to current values'
  }
  if (Array.isArray(v.ease)) text += ` · eased ${v.ease.join(', ')}`
  return text
}

// ---------------------------------------------------------------------------
// Field comparison

export type FieldRow = {
  /** `value` for a plain value, else a dotted path like `handles.0`. */
  path: string
  base: unknown
  theirs: unknown
  mine: unknown
  /** The sides don't all agree. */
  differs: boolean
}

function flatten(v: unknown, prefix: string, out: Map<string, unknown>) {
  if (
    v !== undefined &&
    (isColourValue(v) ||
      isGradientValue(v) ||
      (!isObject(v) && !Array.isArray(v)))
  ) {
    out.set(prefix || 'value', v)
    return
  }
  if (v === undefined) return
  const entries = Array.isArray(v)
    ? v.map((x, i) => [String(i), x] as const)
    : Object.entries(v)
  for (const [k, x] of entries) flatten(x, prefix ? `${prefix}.${k}` : k, out)
}

/**
 * The three sides' values field by field, differing fields first, so a
 * change can be read without comparing JSON by eye.
 */
export function compareFields(
  values: Record<MergeSideName, unknown>,
): FieldRow[] {
  const flat = MERGE_SIDES.map((side) => {
    const out = new Map<string, unknown>()
    flatten(values[side], '', out)
    return out
  })
  const paths: string[] = []
  for (const m of flat)
    for (const p of m.keys()) if (!paths.includes(p)) paths.push(p)
  const rows = paths.map((path) => {
    const [base, theirs, mine] = flat.map((m) => m.get(path))
    return {
      path,
      base,
      theirs,
      mine,
      differs: !jsonEqual(base, theirs) || !jsonEqual(base, mine),
    }
  })
  return [...rows.filter((r) => r.differs), ...rows.filter((r) => !r.differs)]
}

// ---------------------------------------------------------------------------
// Keyframe comparison

export type KeyframeRow = {
  position: number
  base?: Keyframe
  theirs?: Keyframe
  mine?: Keyframe
  /** The sides' keyframes at this time differ (value, easing or presence). */
  differs: boolean
}

/** What a keyframe looks like, without its id and time. */
export const keyframeShape = (k: Keyframe | undefined) =>
  k && {
    value: k.value,
    handles: k.handles,
    connectedRight: k.connectedRight,
    type: k.type,
    ease: k.ease,
  }

/**
 * Keyframes of the three sides lined up by time. Tracks recreated on a side
 * get new keyframe ids, so matching by time reads better than by id.
 */
export function compareKeyframes(
  values: Record<MergeSideName, unknown>,
): KeyframeRow[] | undefined {
  const bySide = MERGE_SIDES.map((s) =>
    values[s] === undefined ? [] : keyframesOf(values[s]),
  )
  if (bySide.some((k) => k === undefined)) return undefined
  const key = (t: number) => formatNumber(t)
  const rows = new Map<string, KeyframeRow>()
  MERGE_SIDES.forEach((side, i) => {
    for (const k of bySide[i]!) {
      const row = rows.get(key(k.position)) ?? {
        position: k.position,
        differs: false,
      }
      row[side] = k
      rows.set(key(k.position), row)
    }
  })
  return [...rows.values()]
    .map((r) => ({
      ...r,
      differs:
        !jsonEqual(keyframeShape(r.base), keyframeShape(r.theirs)) ||
        !jsonEqual(keyframeShape(r.base), keyframeShape(r.mine)),
    }))
    .sort((a, b) => a.position - b.position)
}

/**
 * The whole track a keyframe change belongs to, on one side, so the detail
 * pane can show the keyframe in context. `undefined` when that side doesn't
 * animate the prop.
 */
export function trackKeyframes(
  state: OnDiskState,
  path: MergePath,
): Keyframe[] | undefined {
  if (!path.objectKey || !path.prop) return undefined
  const sheet = (
    normalizeState(state) as unknown as {sheetsById: Record<string, Json>}
  ).sheetsById[path.sheetId]
  const seqs = isObject(sheet?.sequencesById) ? sheet!.sequencesById : {}
  const seq = (seqs as Json)[path.variant ?? 'default']
  const tracks =
    isObject(seq) && isObject(seq.tracksByObject)
      ? seq.tracksByObject[path.objectKey]
      : undefined
  if (!isObject(tracks) || !isObject(tracks.trackIdByPropPath)) return undefined
  for (const [encoded, trackId] of Object.entries(tracks.trackIdByPropPath)) {
    let prop: unknown
    try {
      prop = JSON.parse(encoded)
    } catch {
      continue
    }
    if (!jsonEqual(prop, path.prop) || typeof trackId !== 'string') continue
    const data = isObject(tracks.trackData)
      ? tracks.trackData[trackId]
      : undefined
    return keyframesOf(data)
  }
  return undefined
}
