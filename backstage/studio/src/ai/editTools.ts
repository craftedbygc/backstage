// Edit tools. Each one is planned against the live state (which includes the
// pending preview) and returns a PlannedEdit: a summary for the person and an
// `apply` that writes the planned result through stateEditors. Everything
// random (keyframe ids) is fixed at plan time, so replaying the pending edits
// in a new transaction gives the same state each time.

import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {isAnimatedInLite} from '@unseenco/backstage/studio/utils/liteAnimatedProps'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  ObjectAddressKey,
  ProjectId,
  SequenceTrackId,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import {
  generateKeyframeId,
  generateSequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  SerializablePrimitive,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import {
  getUserObjects,
  resolveClipHost,
  resolveObject,
  resolveProject,
  resolveSheet,
} from './addresses'
import type {ClipHostArg, ObjectAddressArg} from './addresses'
import type {
  SequenceClipSource,
  SequenceClipTrack,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {isSheetClip} from '@unseenco/backstage-shared/sequence/sheetClips'
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  canPlayClipSource,
  describeClipUses,
  getClipProblem,
  getPropClipNote,
  getClipsOfObject as getAnimationClips,
  getClipsPlayingObject,
  labelOfClipSource,
  listClipSourceOptions,
  listSheetClipOptions,
  pluralClips,
  readClipRange,
  readClipSourceExtent,
  readClipSourceTracks,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {
  addClipInTransaction,
  defaultClipTiming,
  editClip,
  unitsOfClipSource,
} from '@unseenco/backstage/studio/sequenceClips/editClips'
import {resolveEasing} from './easing'
import type {ResolvedEasing} from './easing'
import {val} from '@unseenco/backstage/dataverse'
import {AiToolError} from './errors'
import {
  getStaticEditAddress,
  getTemplatesSharing,
  isOverriddenElsewhere,
} from '@unseenco/backstage/studio/utils/sharedProps'
import {
  currentValue,
  getClipsOfObject,
  shownVariant,
  getTrackOfProp,
  getTracksOfObject,
  isInVariant,
  requireKeyframes,
  sequenceInfo,
  variantsOf,
} from './model'
import {describePath, readPathArg} from './pathProps'
import type {Json} from './props'
import {
  dotted,
  isLeafProp,
  parseDottedPath,
  readJsonText,
  resolvePropPath,
  toJsonSafe,
  validateLeafValue,
} from './props'
import type {AiToolName} from './toolDefinitions'

export type PlannedEdit = {
  tool: AiToolName
  /** The arguments as called, for the preview listing. */
  args: Json
  /** One line for the person, e.g. "Box / opacity: 2 keyframes, 0s to 0.5s". */
  summary: string
  destructive: boolean
  /** The variant it goes to, when the sheet has more than one. */
  variant?: SequenceVariantId
  apply: (api: ITransactionPrivateApi) => void
}

type ObjAddr = {
  sequenceVariant: SequenceVariantId
  projectId: ProjectId
  sheetId: SheetId
  objectKey: ObjectAddressKey
}

function addrOf(obj: SheetObject): ObjAddr {
  return {
    sequenceVariant: shownVariant(obj.sheet),
    projectId: obj.address.projectId,
    sheetId: obj.address.sheetId,
    objectKey: obj.address.objectKey,
  }
}

function fmtTime(t: number): string {
  return `${Math.round(t * 1000) / 1000}s`
}

function roundTime(t: number): number {
  return Math.round(t * 1e6) / 1e6
}

function label(obj: SheetObject, path?: ReadonlyArray<string>): string {
  const variant = shownVariant(obj.sheet)
  const {sheetId, objectKey} = obj.address
  const name = String(isWholeSheetKey(objectKey) ? sheetId : objectKey)
  return (
    (path && path.length > 0 ? `${name} / ${dotted(path)}` : name) +
    (variant === DEFAULT_SEQUENCE_VARIANT ? '' : ` (${variant})`)
  )
}

const variantField = (sheet: Sheet): {variant?: SequenceVariantId} =>
  variantsOf(sheet).length > 1 ? {variant: shownVariant(sheet)} : {}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function cloneKeyframes(kfs: Keyframe[]): Keyframe[] {
  return JSON.parse(JSON.stringify(kfs)) as Keyframe[]
}

/** Length the sequence must grow to so that `maxTime` is inside it. */
function lengthNeeded(sheet: Sheet, maxTime: number, argPath: string): number {
  const {length} = sequenceInfo(sheet)
  if (maxTime <= length) return length
  if (isSheetInPageMode(sheet)) {
    throw new AiToolError(
      'OUT_OF_RANGE',
      `${fmtTime(maxTime)} is past the end of the sequence (${fmtTime(
        length,
      )}), which follows the page in page mode`,
      {path: argPath},
    )
  }
  return Math.ceil(maxTime * 100 - 1e-9) / 100
}

// --- Writing, inside the transaction -------------------------------------

function draftSequence(api: ITransactionPrivateApi, a: ObjAddr) {
  return api.stateEditors.coreByProject.historic.sheetsById.sequence._ensure({
    projectId: a.projectId,
    sheetId: a.sheetId,
    sequenceVariant: a.sequenceVariant,
  })
}

/**
 * Gives the variant its own version of the object, as "Override in variant"
 * in the outline does. Without it, Studio ignores the static values the
 * variant has for the object. No-op when it has one, and for `default`.
 */
function ensureInVariant(
  api: ITransactionPrivateApi,
  obj: SheetObject,
  a: ObjAddr,
) {
  const {sequenceVariant: variant, ...address} = a
  if (isInVariant(obj, variant)) return
  api.stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.addVariantObjectOverride(
    {...address, variant},
  )
}

function growLength(api: ITransactionPrivateApi, a: ObjAddr, length: number) {
  const seq = draftSequence(api, a)
  if (seq.length < length) {
    api.stateEditors.coreByProject.historic.sheetsById.sequence.setLength({
      projectId: a.projectId,
      sheetId: a.sheetId,
      length,
      sequenceVariant: a.sequenceVariant,
    })
  }
}

/** Makes the prop sequenced if needed and replaces its keyframes. */
function writeTrack(
  api: ITransactionPrivateApi,
  a: ObjAddr,
  path: string[],
  conf: PropTypeConfig,
  keyframes: Keyframe[],
  plannedTrackId: SequenceTrackId,
) {
  const seqEditors = api.stateEditors.coreByProject.historic.sheetsById.sequence
  const propAddr = {
    ...a,
    pathToProp: path,
    trackId: plannedTrackId,
  }
  seqEditors.setPrimitivePropAsSequenced(propAddr, conf)
  const seq = draftSequence(api, a)
  const tracks = seq.tracksByObject[a.objectKey]
  const trackId = tracks?.trackIdByPropPath[encodePathToProp(path)] as
    SequenceTrackId | undefined
  if (!tracks || trackId === undefined) {
    throw new Error(`Could not sequence ${a.objectKey} / ${dotted(path)}`)
  }
  const track = tracks.trackData[trackId]
  const existingIds =
    track?.type === 'BasicKeyframedTrack'
      ? track.keyframes.map((k) => k.id)
      : []
  // replaceKeyframes keeps keyframes it isn't given, so drop those after.
  // (In this order: replaceKeyframes needs the track's draft array.)
  seqEditors.replaceKeyframes({
    ...a,
    trackId,
    keyframes: cloneKeyframes(keyframes),
    snappingFunction: (p) => p,
    lengthCap: seq.length,
  })
  const keep = new Set(keyframes.map((k) => k.id))
  const stale = existingIds.filter((id) => !keep.has(id))
  if (stale.length > 0) {
    seqEditors.deleteKeyframes({
      ...a,
      trackId,
      keyframeIds: stale,
    })
  }
}

/**
 * The id of the prop's track: the existing one, or a new one fixed at plan
 * time so replays and the final commit make the same track.
 */
function plannedTrackId(
  obj: SheetObject,
  path: ReadonlyArray<string>,
): SequenceTrackId {
  return getTrackOfProp(obj, path)?.trackId ?? generateSequenceTrackId()
}

// --- Keyframe list helpers (plan time) ------------------------------------

function newKeyframe(position: number, value: SerializableValue): Keyframe {
  return {
    id: generateKeyframeId(),
    position,
    value,
    handles: [0.5, 1, 0.5, 0],
    connectedRight: true,
    type: 'bezier',
  }
}

/** Sets the easing of the tween from list[i] to list[i + 1]. Returns a new list. */
function easeSegment(
  list: Keyframe[],
  i: number,
  easing: ResolvedEasing,
): Keyframe[] {
  const right = list[i + 1]
  if (!right) return list
  const out = list.slice()
  const {ease: _, ...rest} = list[i]
  const left: Keyframe = {...rest, type: 'bezier', connectedRight: true}
  switch (easing.kind) {
    case 'bezier': {
      const [x1, y1, x2, y2] = easing.bezier
      out[i] = {
        ...left,
        handles: [left.handles[0], left.handles[1], x1, y1],
      }
      out[i + 1] = {
        ...right,
        handles: [x2, y2, right.handles[2], right.handles[3]],
      }
      return out
    }
    case 'hold':
      out[i] = {...left, type: 'hold'}
      return out
    case 'ease':
      out[i] = {...left, ease: easing.ease}
      return out
    default: {
      const exhaustive: never = easing
      return exhaustive
    }
  }
}

type KeyframeSelection = {keyframeIds?: string[]; range?: number[]}

/** Indices of the selected keyframes; all of them when nothing is given. */
function selectKeyframes(
  kfs: Keyframe[],
  sel: KeyframeSelection,
  opts: {allowMissingIds?: boolean} = {},
): number[] {
  if (sel.keyframeIds && sel.range) {
    throw new AiToolError(
      'INVALID_ARGS',
      'Give keyframeIds or range, not both',
      {path: 'range'},
    )
  }
  if (sel.keyframeIds) {
    const ids = kfs.map((k) => k.id as string)
    if (!opts.allowMissingIds) {
      sel.keyframeIds.forEach((id, i) => {
        if (!ids.includes(id)) {
          throw new AiToolError(
            'KEYFRAME_NOT_FOUND',
            `No keyframe "${id}" on this prop`,
            {
              path: `keyframeIds.${i}`,
              hint: `Keyframe ids: ${ids.join(
                ', ',
              )}. Ids change only when keyframes are deleted and made again; call getTrack for the current ones.`,
            },
          )
        }
      })
    }
    return kfs
      .map((k, i) => (sel.keyframeIds!.includes(k.id) ? i : -1))
      .filter((i) => i !== -1)
  }
  if (sel.range) {
    const [from, to] = sel.range
    if (to < from) {
      throw new AiToolError(
        'INVALID_ARGS',
        'range must be [from, to] with from <= to',
        {
          path: 'range',
        },
      )
    }
    return kfs
      .map((k, i) =>
        k.position >= from - 1e-9 && k.position <= to + 1e-9 ? i : -1,
      )
      .filter((i) => i !== -1)
  }
  return kfs.map((_, i) => i)
}

function requireLeaf(
  obj: SheetObject,
  path: string[],
  conf: PropTypeConfig,
  forAnimation: boolean,
) {
  if (!isLeafProp(conf)) {
    const kids =
      conf.type === 'compound' ? Object.keys(conf.props).join(', ') : ''
    throw new AiToolError(
      'UNSUPPORTED',
      `"${dotted(path)}" is a ${
        conf.type
      } prop; animate its sub-props one by one`,
      {path: 'propPath', hint: kids ? `Sub-props: ${kids}` : undefined},
    )
  }
  if (conf.type === 'image' || conf.type === 'file') {
    throw new AiToolError(
      'UNSUPPORTED',
      `Props of type "${conf.type}" can't be edited by these tools`,
      {path: 'propPath'},
    )
  }
  if (forAnimation && conf.type === 'path') {
    throw new AiToolError(
      'NOT_SEQUENCABLE',
      `"${dotted(path)}" is a path, which has times of its own instead of keyframes`,
      {
        path: 'propPath',
        hint: 'Use addClip on the object that should move along it, and setStatic to change the path.',
      },
    )
  }
  if (forAnimation && obj.template.isNonSequencablePropPath(path)) {
    throw new AiToolError(
      'NOT_SEQUENCABLE',
      `"${dotted(
        path,
      )}" can't be animated (it is static or transient by design)`,
      {path: 'propPath', hint: 'Use setStatic.'},
    )
  }
}

// --- Tools -----------------------------------------------------------------

export function planSetStatic(
  studio: Studio,
  args: {
    object: ObjectAddressArg
    propPath: string
    value: unknown
    thisSheetOnly?: boolean
  },
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  const a = addrOf(obj)
  const {path, conf} = resolvePropPath(obj, args.propPath)
  const tracks = getTracksOfObject(obj)

  const leaves: Array<{path: string[]; value: SerializableValue}> = []
  const collect = (
    p: string[],
    c: PropTypeConfig,
    v: unknown,
    argPath: string,
  ) => {
    if (c.type === 'compound') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        throw new AiToolError(
          'INVALID_VALUE',
          `"${dotted(p)}" is a compound prop; pass an object of its sub-props`,
          {
            path: argPath,
            hint: `Sub-props: ${Object.keys(c.props).join(', ')}`,
          },
        )
      }
      for (const key of Object.keys(v as object)) {
        const child = (c.props as Record<string, PropTypeConfig>)[key]
        if (!child) {
          throw new AiToolError(
            'PROP_NOT_FOUND',
            `"${dotted(p)}" has no sub-prop "${key}"`,
            {
              path: `${argPath}.${key}`,
              hint: `Sub-props: ${Object.keys(c.props).join(', ')}`,
            },
          )
        }
        collect(
          [...p, key],
          child,
          (v as Record<string, unknown>)[key],
          `${argPath}.${key}`,
        )
      }
      return
    }
    requireLeaf(obj, p, c, false)
    if (obj.template.isTransientPropPath(p)) {
      throw new AiToolError(
        'UNSUPPORTED',
        `"${dotted(p)}" is transient: it is set by code and not saved`,
        {path: argPath},
      )
    }
    if (tracks.has(dotted(p))) {
      throw new AiToolError('PROP_IS_ANIMATED', `"${dotted(p)}" is animated`, {
        path: argPath,
        hint: 'Use animateProp to change its keyframes, or clearAnimation to make it static.',
      })
    }
    if (isAnimatedInLite(obj, p, a.sequenceVariant)) {
      throw new AiToolError('PROP_IS_ANIMATED', `"${dotted(p)}" is animated`, {
        path: argPath,
        hint: 'A static value would not show, and Backstage Lite cannot edit keyframes. The person can change it in full Studio.',
      })
    }
    leaves.push({
      path: p,
      value:
        c.type === 'path'
          ? readPathArg(obj, v, currentValue(obj, p), argPath)
          : validateLeafValue(c, v, argPath),
    })
  }
  collect(path, conf, readJsonText(conf, args.value), 'value')

  // As in the details pane: a shared value, unless this sheet overrides it or
  // the shown variant has its own version of the object.
  const addressOf = (
    leafPath: string[],
    sheetsById: Parameters<typeof getStaticEditAddress>[2],
  ): ObjAddr =>
    args.thisSheetOnly || a.sequenceVariant !== DEFAULT_SEQUENCE_VARIANT
      ? a
      : getStaticEditAddress(obj, leafPath, sheetsById, a.sequenceVariant)

  const sheetsNow = val(obj.template.project.pointers.historic.sheetsById)
  const sharedLeaves = leaves.filter(
    (leaf) => addressOf(leaf.path, sheetsNow).sheetId !== a.sheetId,
  )
  const alsoChanges = getTemplatesSharing(obj.template)
    .filter(
      (t) =>
        t !== obj.template &&
        sharedLeaves.some(
          (leaf) =>
            t.isSharedPropPath(leaf.path) &&
            !isOverriddenElsewhere(t, leaf.path, sheetsNow),
        ),
    )
    .map((t) => `${t.address.sheetId} / ${t.address.objectKey}`)

  const drivenBy = leaves
    .map((leaf) => getPropClipNote(obj, leaf.path, a.sequenceVariant))
    .find((note) => note?.mode === 'replace')?.label

  return {
    tool: 'setStatic',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj, path)}: set to ${
      conf.type === 'path'
        ? describePath(leaves[0].value as PathValue)
        : JSON.stringify(toJsonSafe(args.value))
    }${
      sharedLeaves.length > 0
        ? alsoChanges.length > 0
          ? ` (shared: also changes ${alsoChanges.join(', ')})`
          : ' (shared)'
        : ''
    }${drivenBy ? ` (does not show now. ${drivenBy})` : ''}`,
    destructive: false,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      const {sheetsById} = api.drafts.historic.coreByProject[a.projectId]
      for (const leaf of leaves) {
        api.stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp(
          {
            ...addressOf(leaf.path, sheetsById),
            pathToProp: leaf.path,
            value: leaf.value as SerializablePrimitive,
          },
        )
      }
    },
  }
}

export function planAnimateProp(
  studio: Studio,
  args: {
    object: ObjectAddressArg
    propPath: string
    keyframes: Array<{time: number; value: unknown; easing?: unknown}>
    replaceExisting?: boolean
  },
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  const a = addrOf(obj)
  const {path, conf} = resolvePropPath(obj, args.propPath)
  requireLeaf(obj, path, conf, true)

  const track = getTrackOfProp(obj, path)
  if (track && !track.keyframes) {
    requireKeyframes(obj, path) // throws the clip error
  }
  const existing = track?.keyframes ?? []

  const input = args.keyframes.map((k, i) => ({
    time: roundTime(k.time),
    value: validateLeafValue(conf, k.value, `keyframes.${i}.value`),
    easing:
      k.easing === undefined
        ? undefined
        : resolveEasing(k.easing, `keyframes.${i}.easing`),
    index: i,
  }))
  const seen = new Map<number, number>()
  for (const k of input) {
    if (seen.has(k.time)) {
      throw new AiToolError(
        'INVALID_ARGS',
        `Two keyframes at ${fmtTime(k.time)}`,
        {path: `keyframes.${k.index}.time`},
      )
    }
    seen.set(k.time, k.index)
  }
  input.sort((x, y) => x.time - y.time)

  const kept = args.replaceExisting ? [] : existing.slice()
  let list: Keyframe[] = kept.slice()
  for (const k of input) {
    const at = list.findIndex((kf) => Math.abs(kf.position - k.time) < 1e-6)
    if (at !== -1) {
      list[at] = {...list[at], value: k.value}
    } else {
      list.push(newKeyframe(k.time, k.value))
    }
  }
  list.sort((x, y) => x.position - y.position)

  // Easing on the last keyframe alone does nothing, and means the agent thinks
  // easing applies to the tween *into* a keyframe. Say so instead of dropping it.
  const last = input[input.length - 1]
  if (
    last.easing &&
    !input[input.length - 2]?.easing &&
    list.length > 1 &&
    Math.abs(list[list.length - 1].position - last.time) < 1e-6
  ) {
    throw new AiToolError(
      'INVALID_ARGS',
      `The keyframe at ${fmtTime(
        last.time,
      )} is the last one, so its easing would do nothing`,
      {
        path: `keyframes.${last.index}.easing`,
        hint: 'Easing applies to the tween from a keyframe to the next one: put it on the keyframe the movement starts from.',
      },
    )
  }

  for (const k of input) {
    if (!k.easing) continue
    const i = list.findIndex((kf) => Math.abs(kf.position - k.time) < 1e-6)
    list = easeSegment(list, i, k.easing)
  }

  const maxTime = list.length > 0 ? list[list.length - 1].position : 0
  const length = lengthNeeded(sheet, maxTime, 'keyframes')
  const grows = length > sequenceInfo(sheet).length

  const removed = args.replaceExisting ? existing.length : 0
  const times = input.map((k) => k.time)
  const final = list
  const trackId = plannedTrackId(obj, path)
  return {
    tool: 'animateProp',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary:
      `${label(obj, path)}: ${plural(input.length, 'keyframe')} from ${fmtTime(
        Math.min(...times),
      )} to ${fmtTime(Math.max(...times))}` +
      (removed > 0 ? `, replacing ${plural(removed, 'keyframe')}` : '') +
      (grows ? `; sequence grows to ${fmtTime(length)}` : ''),
    destructive: removed > 0,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      growLength(api, a, length)
      writeTrack(api, a, path, conf, final, trackId)
    },
  }
}

export function planSetEasing(
  studio: Studio,
  args: {
    object: ObjectAddressArg
    propPath?: string
    keyframeIds?: string[]
    range?: number[]
    easing: unknown
  },
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  if (args.propPath === undefined) return planSetClipEasing(obj, args)
  const a = addrOf(obj)
  const {path, conf} = resolvePropPath(obj, args.propPath)
  requireLeaf(obj, path, conf, true)
  const kfs = requireKeyframes(obj, path)
  const easing = resolveEasing(args.easing, 'easing')

  let starts = selectKeyframes(kfs, args)
  if (args.range) {
    // A tween is inside the range when both its ends are.
    starts = starts.filter((i) => starts.includes(i + 1))
  }
  starts = starts.filter((i) => i < kfs.length - 1)
  if (starts.length === 0) {
    throw new AiToolError(
      'INVALID_ARGS',
      'No tween starts at the selected keyframes',
      {
        path: args.keyframeIds ? 'keyframeIds' : 'range',
        hint: 'A tween runs from a keyframe to the next one; the last keyframe starts none.',
      },
    )
  }

  let list = kfs.slice()
  for (const i of starts) list = easeSegment(list, i, easing)

  const trackId = plannedTrackId(obj, path)
  const name =
    typeof args.easing === 'string' ? args.easing : JSON.stringify(args.easing)
  return {
    tool: 'setEasing',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj, path)}: ${name} on ${plural(
      starts.length,
      'tween',
    )}`,
    destructive: false,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      writeTrack(api, a, path, conf, list, trackId)
    },
  }
}

/** Easing the whole clip of an object that stands for a GSAP or Anime.js animation. */
function planSetClipEasing(
  obj: SheetObject,
  args: {keyframeIds?: string[]; range?: number[]; easing: unknown},
): PlannedEdit {
  const clips = getClipsOfObject(obj)
  if (clips.length === 0) {
    throw new AiToolError(
      'INVALID_ARGS',
      `"${obj.address.objectKey}" has no GSAP or Anime.js clip on the sequence, so give a propPath`,
      {path: 'propPath'},
    )
  }
  if (args.keyframeIds || args.range) {
    throw new AiToolError('INVALID_ARGS', 'A clip has no keyframes to pick', {
      path: args.keyframeIds ? 'keyframeIds' : 'range',
      hint: 'Leave it out: the easing applies to the whole clip.',
    })
  }
  const easing = resolveEasing(args.easing, 'easing')
  if (easing.kind !== 'bezier') {
    throw new AiToolError('UNSUPPORTED', `A clip can't use "${easing.kind}"`, {
      path: 'easing',
      hint: 'Use a preset that is a single curve, or a bezier [x1, y1, x2, y2].',
    })
  }
  const {bezier} = easing
  if (bezier.some((v) => v < 0 || v > 1)) {
    throw new AiToolError(
      'OUT_OF_RANGE',
      "A clip's easing can't go past its start or end: all four numbers must be between 0 and 1",
      {path: 'easing', hint: 'The back presets do. Use another one.'},
    )
  }

  const a = addrOf(obj)
  const name =
    typeof args.easing === 'string' ? args.easing : JSON.stringify(args.easing)
  return {
    tool: 'setEasing',
    args: toJsonSafe(args) ?? null,
    ...variantField(obj.sheet),
    summary: `${label(obj)}: ${name} on ${
      clips.length === 1 ? 'the clip' : plural(clips.length, 'clip')
    }`,
    destructive: false,
    apply: (api) => {
      for (const {trackId} of clips) {
        api.stateEditors.coreByProject.historic.sheetsById.sequence.setGsapClipTrackEase(
          {...a, trackId, ease: bezier},
        )
      }
    },
  }
}

export function planShiftKeyframes(
  studio: Studio,
  args: {
    object: ObjectAddressArg
    propPath?: string
    keyframeIds?: string[]
    range?: number[]
    by?: number
    scale?: number
    origin?: number
  },
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  const a = addrOf(obj)
  const by = args.by ?? 0
  const scale = args.scale ?? 1
  const origin = args.origin ?? 0
  if (by === 0 && scale === 1) {
    throw new AiToolError('INVALID_ARGS', 'Nothing to do: give by or scale', {
      path: 'by',
    })
  }

  let targets: Array<{path: string[]; conf: PropTypeConfig; kfs: Keyframe[]}>
  if (args.propPath !== undefined) {
    const {path, conf} = resolvePropPath(obj, args.propPath)
    targets = [{path, conf, kfs: requireKeyframes(obj, path)}]
  } else {
    targets = []
    for (const [key, t] of getTracksOfObject(obj)) {
      if (!t.keyframes || t.keyframes.length === 0) continue
      const path = parseDottedPath(key)
      targets.push({
        path,
        conf: resolvePropPath(obj, key).conf,
        kfs: t.keyframes,
      })
    }
    if (targets.length === 0) {
      throw new AiToolError(
        'NOT_ANIMATED',
        `"${obj.address.objectKey}" has no animated props`,
        {path: 'object'},
      )
    }
  }

  if (args.keyframeIds) {
    const all = targets.flatMap((t) => t.kfs.map((k) => k.id as string))
    args.keyframeIds.forEach((id, i) => {
      if (!all.includes(id)) {
        throw new AiToolError('KEYFRAME_NOT_FOUND', `No keyframe "${id}"`, {
          path: `keyframeIds.${i}`,
          hint: 'Call getTrack for the current keyframe ids.',
        })
      }
    })
  }

  let moved = 0
  let overwritten = 0
  let maxTime = 0
  const writes: Array<{
    path: string[]
    conf: PropTypeConfig
    list: Keyframe[]
    trackId: SequenceTrackId
  }> = []
  for (const t of targets) {
    const selected = new Set(
      selectKeyframes(t.kfs, args, {allowMissingIds: true}),
    )
    if (selected.size === 0) continue
    const shifted: Keyframe[] = []
    const others: Keyframe[] = []
    t.kfs.forEach((k, i) => {
      if (!selected.has(i)) {
        others.push(k)
        return
      }
      const position = roundTime(origin + (k.position - origin) * scale + by)
      if (position < 0) {
        throw new AiToolError(
          'OUT_OF_RANGE',
          `A keyframe of "${dotted(t.path)}" would move to ${fmtTime(
            position,
          )}, before the start`,
          {path: 'by'},
        )
      }
      shifted.push({...k, position})
    })
    const survivors = others.filter((o) => {
      const hit = shifted.some((s) => Math.abs(s.position - o.position) < 1e-6)
      if (hit) overwritten++
      return !hit
    })
    const list = [...survivors, ...shifted].sort(
      (x, y) => x.position - y.position,
    )
    moved += shifted.length
    maxTime = Math.max(maxTime, list[list.length - 1]?.position ?? 0)
    writes.push({
      path: t.path,
      conf: t.conf,
      list,
      trackId: plannedTrackId(obj, t.path),
    })
  }
  if (moved === 0) {
    throw new AiToolError('INVALID_ARGS', 'No keyframes selected', {
      path: args.keyframeIds ? 'keyframeIds' : 'range',
    })
  }

  const length = lengthNeeded(sheet, maxTime, 'by')
  const grows = length > sequenceInfo(sheet).length
  const what = [
    by !== 0 ? `moved by ${fmtTime(by)}` : '',
    scale !== 1 ? `stretched ×${scale} from ${fmtTime(origin)}` : '',
  ]
    .filter(Boolean)
    .join(' and ')
  return {
    tool: 'shiftKeyframes',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary:
      `${label(
        obj,
        args.propPath !== undefined ? writes[0].path : undefined,
      )}: ${plural(moved, 'keyframe')} ${what}` +
      (overwritten > 0
        ? `, replacing ${plural(overwritten, 'keyframe')} they landed on`
        : '') +
      (grows ? `; sequence grows to ${fmtTime(length)}` : ''),
    destructive: overwritten > 0,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      growLength(api, a, length)
      for (const w of writes) {
        writeTrack(api, a, w.path, w.conf, w.list, w.trackId)
      }
    },
  }
}

export function planDeleteKeyframes(
  studio: Studio,
  args: {
    object: ObjectAddressArg
    propPath: string
    keyframeIds?: string[]
    range?: number[]
  },
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  const a = addrOf(obj)
  const {path, conf} = resolvePropPath(obj, args.propPath)
  const kfs = requireKeyframes(obj, path)
  const selected = new Set(selectKeyframes(kfs, args))
  if (selected.size === 0) {
    throw new AiToolError('INVALID_ARGS', 'No keyframes in that range', {
      path: 'range',
    })
  }
  const list = kfs.filter((_, i) => !selected.has(i))
  const trackId = plannedTrackId(obj, path)
  return {
    tool: 'deleteKeyframes',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj, path)}: delete ${selected.size} of ${plural(
      kfs.length,
      'keyframe',
    )}`,
    destructive: true,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      writeTrack(api, a, path, conf, list, trackId)
    },
  }
}

export function planSetSequenceLength(
  studio: Studio,
  args: {projectId: string; sheetId?: string; length: number},
): PlannedEdit {
  const project = resolveProject(studio, args.projectId)
  const sheet = resolveSheet(project, args.sheetId)
  const variant = shownVariant(sheet)
  if (isSheetInPageMode(sheet)) {
    throw new AiToolError(
      'UNSUPPORTED',
      `Sheet "${sheet.address.sheetId}" is in page mode: its length follows the page`,
    )
  }
  const length = Math.max(0.01, parseFloat(args.length.toFixed(2)))
  let past = 0
  for (const obj of getUserObjects(sheet)) {
    for (const t of getTracksOfObject(obj).values()) {
      past += (t.keyframes ?? []).filter((k) => k.position > length).length
    }
  }
  const projectId = project.address.projectId
  const sheetId = sheet.address.sheetId
  return {
    tool: 'setSequenceLength',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary:
      `${sheetId}${variant === DEFAULT_SEQUENCE_VARIANT ? '' : ` (${variant})`}: sequence length ${fmtTime(
        sequenceInfo(sheet).length,
      )} → ${fmtTime(length)}` +
      (past > 0 ? ` (${plural(past, 'keyframe')} past the new end)` : ''),
    destructive: past > 0,
    apply: (api) =>
      api.stateEditors.coreByProject.historic.sheetsById.sequence.setLength({
        projectId,
        sheetId,
        length,
        sequenceVariant: variant,
      }),
  }
}

export function planClearAnimation(
  studio: Studio,
  args: {object: ObjectAddressArg; propPath: string; value?: unknown},
): PlannedEdit {
  const {obj, sheet} = resolveObject(studio, args.object)
  const a = addrOf(obj)
  const {path, conf} = resolvePropPath(obj, args.propPath)
  const tracks = getTracksOfObject(obj)
  const prefix = dotted(path)

  const leaves: Array<{path: string[]; value: SerializableValue}> = []
  if (isLeafProp(conf)) {
    if (!tracks.has(prefix)) {
      throw new AiToolError('NOT_ANIMATED', `"${prefix}" is not animated`, {
        path: 'propPath',
      })
    }
    const value =
      args.value !== undefined
        ? validateLeafValue(conf, args.value, 'value')
        : (toJsonSafe(currentValue(obj, path)) as SerializableValue)
    leaves.push({path, value})
  } else {
    if (args.value !== undefined) {
      throw new AiToolError(
        'INVALID_ARGS',
        'value only works on a single prop; leave it out for a compound one',
        {path: 'value'},
      )
    }
    for (const key of tracks.keys()) {
      if (key.startsWith(prefix + '.')) {
        const p = parseDottedPath(key)
        leaves.push({
          path: p,
          value: toJsonSafe(currentValue(obj, p)) as SerializableValue,
        })
      }
    }
    if (leaves.length === 0) {
      throw new AiToolError(
        'NOT_ANIMATED',
        `Nothing under "${prefix}" is animated`,
        {path: 'propPath'},
      )
    }
  }

  let removed = 0
  for (const l of leaves) {
    removed += tracks.get(dotted(l.path))?.keyframes?.length ?? 0
  }
  return {
    tool: 'clearAnimation',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj, path)}: remove animation (${plural(
      removed,
      'keyframe',
    )}), keep it at ${leaves
      .map((l) => JSON.stringify(toJsonSafe(l.value)))
      .join(', ')}`,
    destructive: true,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      for (const l of leaves) {
        api.stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsStatic(
          {
            ...a,
            pathToProp: l.path,
            value: l.value as SerializablePrimitive,
          },
        )
      }
    },
  }
}

// --- Animation clips -------------------------------------------------------

type ClipFields = {
  start?: number
  duration?: number
  mode?: 'replace' | 'add'
  sourceStart?: number
  sourceEnd?: number
  cycleDuration?: number | null
}

const clipSummary = (clip: Omit<SequenceClipTrack, 'type'>) =>
  `${fmtTime(clip.start)} to ${fmtTime(clip.start + clip.duration)}` +
  (clip.mode === 'add' ? ', added to its values' : '') +
  (clip.cycleDuration ? `, looping every ${fmtTime(clip.cycleDuration)}` : '')

function assertSourceRange(from: number, to: number, args: ClipFields) {
  if (args.sourceStart === undefined && args.sourceEnd === undefined) return
  if (to > from) return
  throw new AiToolError(
    'INVALID_ARGS',
    `The source range is empty: ${fmtTime(from)} to ${fmtTime(to)}`,
    {path: args.sourceEnd === undefined ? 'sourceStart' : 'sourceEnd'},
  )
}

function assertClipWorks(
  obj: SheetObject,
  clip: Omit<SequenceClipTrack, 'type'>,
  path: string,
) {
  const problem = getClipProblem(obj, {clip} as SequenceClip)
  if (problem) throw new AiToolError('UNSUPPORTED', problem, {path})
}

function assertSheetClipMode(clip: Pick<SequenceClipTrack, 'mode'>) {
  if (clip.mode !== 'add') return
  throw new AiToolError(
    'UNSUPPORTED',
    'A clip of a whole sheet plays it as it is: it has no mode',
    {path: 'mode'},
  )
}

/** The source of a new clip of a whole sheet, when it can be on this one. */
function requireSheetSource(
  obj: SheetObject,
  source: {sheetId: string; variant?: string; path?: string},
): SequenceClipSource {
  if (!isWholeSheetKey(obj.address.objectKey)) {
    throw new AiToolError(
      'INVALID_ARGS',
      'An object plays another object: give source.objectKey',
      {
        path: 'source',
        hint: 'To play a whole sheet, give the sheet it should play on as object: {projectId, sheetId}.',
      },
    )
  }
  const wrong = source.variant ? 'variant' : source.path ? 'path' : undefined
  if (wrong) {
    throw new AiToolError(
      'INVALID_ARGS',
      `A clip of a whole sheet has no ${wrong}`,
      {
        path: `source.${wrong}`,
        hint:
          wrong === 'variant' ? 'It plays the one the sheet shows.' : undefined,
      },
    )
  }
  const options = listSheetClipOptions(obj.sheet.project, obj.address.sheetId)
  const option = options.find((o) => o.sheetId === source.sheetId)
  if (option && !option.isLoop) return option.source
  const isLoop = option || source.sheetId === obj.address.sheetId
  throw new AiToolError(
    isLoop ? 'UNSUPPORTED' : 'SHEET_NOT_FOUND',
    isLoop
      ? `"${source.sheetId}" would play itself, as it plays or is "${obj.address.sheetId}"`
      : `No sheet "${source.sheetId}" to play`,
    {
      path: 'source.sheetId',
      hint: `Sheets it can play: ${
        options
          .filter((o) => !o.isLoop)
          .map((o) => JSON.stringify(o.sheetId))
          .join(', ') || 'none'
      }`,
    },
  )
}

export function planAddClip(
  studio: Studio,
  args: ClipFields & {
    object: ClipHostArg
    source: {
      sheetId: string
      /** None: the whole sheet. */
      objectKey?: string
      variant?: string
      path?: string
    }
    start: number
  },
): PlannedEdit {
  const {obj, sheet} = resolveClipHost(studio, args.object)
  const a = addrOf(obj)
  const {sheetId, objectKey, variant, path} = args.source
  if (objectKey !== undefined && isWholeSheetKey(obj.address.objectKey)) {
    throw new AiToolError(
      'INVALID_ARGS',
      'A sheet plays whole sheets: leave source.objectKey out, or give an object of the sheet to play it on',
      {path: 'source.objectKey'},
    )
  }
  const source =
    objectKey === undefined
      ? requireSheetSource(obj, args.source)
      : ({
          sheetId,
          objectKey,
          ...(path
            ? {pathProp: encodePathToProp(path.split('.'))}
            : variant && variant !== DEFAULT_SEQUENCE_VARIANT
              ? {variant}
              : {}),
        } as SequenceClipSource)

  if (objectKey === undefined) {
    assertSheetClipMode(args)
  } else if (!canPlayClipSource(obj, source)) {
    const options = listClipSourceOptions(obj).map((o) => o.label)
    const hasTracks =
      readClipSourceTracks(obj.template.project, source).length > 0
    throw new AiToolError(
      hasTracks || path ? 'UNSUPPORTED' : 'NOT_ANIMATED',
      path
        ? `"${labelOfClipSource(source)}" is no path, or this object has no position to move along it`
        : hasTracks
          ? `"${labelOfClipSource(source)}" animates no prop that this object has`
          : `"${labelOfClipSource(source)}" has no keyframes`,
      {
        path: 'source',
        hint:
          options.length > 0
            ? `Animations it can play (sheet / object): ${options.slice(0, 20).join(', ')}`
            : 'Nothing in this project animates a prop this object has.',
      },
    )
  }

  const extent = readClipSourceExtent(obj.template.project, source)
  const from = args.sourceStart ?? extent.from
  const to = args.sourceEnd ?? extent.to
  assertSourceRange(from, to, args)
  const natural = defaultClipTiming(
    sheet,
    {from, to},
    args.start,
    unitsOfClipSource(obj, source),
  )
  const clip: Omit<SequenceClipTrack, 'type'> = {
    source,
    start: roundTime(args.start),
    duration: roundTime(args.duration ?? natural.duration),
    sourceStart: from,
    sourceEnd: to,
    mode: args.mode,
    cycleDuration: args.cycleDuration ?? undefined,
  }
  // A sheet that isn't on this page can be on another one that has this sheet
  if (!isSheetClip(clip)) assertClipWorks(obj, clip, 'mode')
  // Fails when a page can't get longer. Adding the clip makes the sequence longer.
  lengthNeeded(sheet, clip.start + clip.duration, 'duration')

  const trackId = generateSequenceTrackId()
  return {
    tool: 'addClip',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj)}: play ${labelOfClipSource(source)}, ${clipSummary(clip)}`,
    destructive: false,
    apply: (api) => {
      addClipInTransaction(api, obj, clip, a.sequenceVariant, trackId)
    },
  }
}

function requireClip(obj: SheetObject, clipId: string): SequenceClip {
  const clips = getAnimationClips(obj, shownVariant(obj.sheet))
  const clip = clips.find((c) => c.trackId === clipId)
  if (clip) return clip
  throw new AiToolError(
    'CLIP_NOT_FOUND',
    `${label(obj)} has no animation clip "${clipId}"`,
    {
      path: 'clipId',
      hint:
        clips.length > 0
          ? `Its clips: ${clips
              .map((c) => `${c.trackId} (${labelOfClipSource(c.clip.source)})`)
              .join(', ')}`
          : 'It has none. Use addClip to add one.',
    },
  )
}

export function planUpdateClip(
  studio: Studio,
  {
    object,
    clipId,
    ...fields
  }: ClipFields & {object: ClipHostArg; clipId: string},
): PlannedEdit {
  const {obj, sheet} = resolveClipHost(studio, object)
  const a = addrOf(obj)
  const {clip} = requireClip(obj, clipId)
  if (Object.keys(fields).length === 0) {
    throw new AiToolError('INVALID_ARGS', 'Nothing to change was given', {
      hint: 'Give at least one of start, duration, mode, sourceStart, sourceEnd and cycleDuration.',
    })
  }

  const patch: Partial<Omit<SequenceClipTrack, 'type'>> = {}
  if (fields.start !== undefined) patch.start = roundTime(fields.start)
  if (fields.duration !== undefined) patch.duration = roundTime(fields.duration)
  if (fields.mode !== undefined) patch.mode = fields.mode
  if (fields.sourceStart !== undefined) patch.sourceStart = fields.sourceStart
  if (fields.sourceEnd !== undefined) patch.sourceEnd = fields.sourceEnd
  if (fields.cycleDuration !== undefined) {
    patch.cycleDuration = fields.cycleDuration ?? undefined
  }
  const next = {...clip, ...patch}
  const {from, to} = readClipRange(obj.template.project, next)
  assertSourceRange(from, to, fields)
  if (isSheetClip(clip)) assertSheetClipMode(fields)
  else if (fields.mode !== undefined) assertClipWorks(obj, next, 'mode')
  lengthNeeded(
    sheet,
    next.start + next.duration,
    fields.duration === undefined ? 'start' : 'duration',
  )

  return {
    tool: 'updateClip',
    args: toJsonSafe({object, clipId, ...fields}) ?? null,
    ...variantField(sheet),
    summary: `${label(obj)}: clip of ${labelOfClipSource(clip.source)}, ${clipSummary(next)}`,
    destructive: false,
    apply: (api) => {
      // Copies the clip, with its id, when the variant only inherits it.
      ensureInVariant(api, obj, a)
      editClip(
        api,
        {...obj.address, ...a, trackId: clipId as SequenceTrackId},
        patch,
      )
    },
  }
}

export function planRemoveClip(
  studio: Studio,
  args: {object: ClipHostArg; clipId: string},
): PlannedEdit {
  const {obj, sheet} = resolveClipHost(studio, args.object)
  const a = addrOf(obj)
  const {clip} = requireClip(obj, args.clipId)
  return {
    tool: 'removeClip',
    args: toJsonSafe(args) ?? null,
    ...variantField(sheet),
    summary: `${label(obj)}: remove the clip of ${labelOfClipSource(clip.source)}`,
    destructive: true,
    apply: (api) => {
      ensureInVariant(api, obj, a)
      api.stateEditors.coreByProject.historic.sheetsById.sequence.deleteSequenceClipTrack(
        {...a, trackId: args.clipId as SequenceTrackId},
      )
    },
  }
}

/** Says which clips play the object that an edit changes. */
export function withClipUses(
  studio: Studio,
  args: {object: ObjectAddressArg},
  edit: PlannedEdit,
): PlannedEdit {
  const {obj, project} = resolveObject(studio, args.object)
  const uses = getClipsPlayingObject(project, obj.address).filter(
    ({clip: {source}}) =>
      (source.variant ?? DEFAULT_SEQUENCE_VARIANT) === shownVariant(obj.sheet),
  )
  return uses.length === 0
    ? edit
    : {
        ...edit,
        summary: `${edit.summary} (also changes ${pluralClips(uses.length)}: ${describeClipUses(uses)})`,
      }
}
