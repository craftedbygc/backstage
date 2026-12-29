/**
 * Reading animation clips in Studio: what they play, which props they drive and
 * what uses a source. Everything here is reactive when called in a prism.
 */
import type {
  SequenceClipSource,
  SequenceClipTrack,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type Project from '@unseenco/backstage/projects/Project'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {
  getPropConfigByPath,
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {Prism} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import createKeyframedTrackReader from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {
  listPathLeaves,
  positionInValues,
} from '@unseenco/backstage-shared/sequence/pathOnObject'
import type {Vec3} from '@unseenco/backstage-shared/paths/pathValue'
import createSequenceClipPlayer, {
  getConfigOfPropForClip,
  getReplacingClip,
  readAddedByClips,
} from '@unseenco/backstage-shared/sequence/createSequenceClipPlayer'
import type {SequenceClipPlayer} from '@unseenco/backstage-shared/sequence/createSequenceClipPlayer'
import {getSequenceClipsOfObject} from '@unseenco/backstage-shared/sequence/getSequenceClipsOfObject'
import {
  listSequenceClipSourceTracks,
  sequenceClipRange,
  sequenceClipSourceExtent,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {
  SequenceClip,
  SequenceClipRange,
  SequenceClipSourceTrack,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  isBasicKeyframedTrack,
  isSequenceClipTrack,
} from '@unseenco/backstage-shared/sequence/trackData'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {
  ObjectAddressKey,
  SequenceTrackId,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import {
  doesSheetContain,
  isSheetClip,
  sheetClipRange,
} from '@unseenco/backstage-shared/sequence/sheetClips'
import {
  isWholeSheetKey,
  WHOLE_SHEET_KEY,
} from '@unseenco/backstage-shared/utils/wholeSheet'
import {isSharedSheetId} from '@unseenco/backstage-shared/utils/sharedObjects'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {getPathOfClip, listPathSources, nameOfPathProp} from './pathSources'
import {isReadOnlyInLite} from '@unseenco/backstage/studio/utils/liteAnimatedProps'

export type SheetsById = Partial<Record<string, SheetState_Historic>>

const sheetsByIdOf = (project: Project): SheetsById =>
  (val(project.pointers.historic.sheetsById) ?? {}) as SheetsById

/** `Scene / Camera`, or for a sheet as a whole, just its name. */
export const labelOfAddress = ({
  sheetId,
  objectKey,
}: {
  sheetId: string
  objectKey: string
}): string =>
  isWholeSheetKey(objectKey)
    ? sheetId
    : `${sheetId} / ${sheetObjectDisplayName(objectKey)}`

/** The {@link labelOfAddress} of what it plays, with the variant when it isn't the default one, or the path's prop. */
export function labelOfClipSource(source: SequenceClipSource): string {
  const {variant} = source
  const pathProp = source.pathProp && nameOfPathProp(source)
  return (
    labelOfAddress(source) +
    (pathProp ? ` · ${pathProp}` : '') +
    (variant && variant !== DEFAULT_SEQUENCE_VARIANT ? ` (${variant})` : '')
  )
}

/** The clips on an object in a variant, by start. None in Studio Lite. */
export function getClipsOfObject(
  obj: SheetObject,
  variant: SequenceVariantId,
): SequenceClip[] {
  return isBackstageLiteStudio()
    ? []
    : val(getSequenceClipsOfObject(obj.template, variant))
}

/** The keyframed tracks a clip plays. Empty when its source is gone. */
export function readClipSourceTracks(
  project: Project,
  source: SequenceClipSource,
): SequenceClipSourceTrack[] {
  return listSequenceClipSourceTracks(
    val(project.pointers.historic.sheetsById[source.sheetId]),
    source,
  )
}

/**
 * How long a sheet's sequence is: in the variant Studio shows, as on the page,
 * or as it is saved when the sheet isn't on the page.
 */
export function readSheetLength(project: Project, sheetId: string): number {
  const template = val(project.sheetTemplatesP)[sheetId]
  const sheet = template && Object.values(val(template.instancesP))[0]
  if (sheet) return val(getStudioSequence(sheet).pointer.length)
  return (
    getSequenceStateFromSheet(
      val(project.pointers.historic.sheetsById[sheetId as SheetId]),
      getStudioActiveSequenceVariant({
        projectId: project.address.projectId,
        sheetId: sheetId as SheetId,
      }),
    )?.length ?? DEFAULT_SHEET_LENGTH
  )
}
/** What core gives a sequence without a saved length. */
const DEFAULT_SHEET_LENGTH = 10

/** All there is to play of a source. */
export const readClipSourceExtent = (
  project: Project,
  source: SequenceClipSource,
): SequenceClipRange =>
  isSheetClip({source})
    ? {from: 0, to: readSheetLength(project, source.sheetId)}
    : sequenceClipSourceExtent(readClipSourceTracks(project, source), source)

/** The part of its source that a clip plays. */
export const readClipRange = (
  project: Project,
  clip: SequenceClipTrack,
): SequenceClipRange =>
  isSheetClip(clip)
    ? sheetClipRange(clip, readSheetLength(project, clip.source.sheetId))
    : sequenceClipRange(clip, readClipSourceTracks(project, clip.source))

/** The source tracks that have a prop on the object to play on. */
function matchingTracks(
  obj: SheetObject,
  tracks: ReadonlyArray<SequenceClipSourceTrack>,
) {
  const config = val(obj.template.configPointer)
  return tracks.flatMap((track) => {
    if (obj.template.isNonSequencablePropPath(track.path)) return []
    const conf = getConfigOfPropForClip(config, track)
    return conf ? [{...track, conf}] : []
  })
}

/** The numbers of an object that moving it along a path sets. */
const pathLeavesOf = (obj: SheetObject) =>
  listPathLeaves(val(obj.template.configPointer), (path) =>
    obj.template.isNonSequencablePropPath(path),
  )

/** Why a clip does nothing, in words for the person. `undefined` when it plays. */
export function getClipProblem(
  obj: SheetObject,
  {clip}: SequenceClip,
): string | undefined {
  if (isSheetClip(clip)) return getSheetClipProblem(obj, clip.source.sheetId)
  const tracks = readClipSourceTracks(obj.template.project, clip.source)
  const label = labelOfClipSource(clip.source)
  if (clip.source.pathProp) {
    if (!getPathOfClip(obj, clip.source)) {
      return `There is no path at “${label}”, so this clip does nothing.`
    }
    return pathLeavesOf(obj).length === 0
      ? 'This object has no position (x, y, z) to move along a path.'
      : undefined
  }
  if (tracks.length === 0) {
    return `“${label}” has no keyframes any more, so this clip does nothing.`
  }
  const matching = matchingTracks(obj, tracks)
  if (matching.length === 0) {
    return `“${label}” only animates props that this object doesn't have, so this clip does nothing.`
  }
  if (clip.mode === 'add' && matching.every((t) => t.conf.type !== 'number')) {
    return `“${label}” animates no numbers, so there is nothing to add.`
  }
  return undefined
}

function getSheetClipProblem(
  {template: {project}, address}: SheetObject,
  childId: string,
): string | undefined {
  if (doesSheetContain(sheetsByIdOf(project), childId, address.sheetId)) {
    return `“${childId}” plays “${address.sheetId}” too, so this clip does nothing.`
  }
  return val(project.sheetTemplatesP)[childId]
    ? undefined
    : `The sheet “${childId}” isn't on this page, so this clip does nothing here.`
}

/** Where an object is at a position of its sheet's sequence. */
function positionOfObjectAt(
  obj: SheetObject,
  variant: SequenceVariantId,
  position: number,
): Vec3 | undefined {
  const values = val(obj.getUnsequencedValues())
  const at = positionInValues(values)
  if (!at) return undefined
  const config = val(obj.template.configPointer)
  for (const {path, of, axis} of pathLeavesOf(obj)) {
    if (of !== 'position') continue
    at[axis] = readValueWithClips(obj, path, variant, position, () => {
      const keyframes = ownKeyframesOf(obj, path, variant)
      return keyframes
        ? createKeyframedTrackReader(getPropConfigByPath(config, path)!)(
            keyframes,
            position,
          )
        : getDeep(values, path)
    }) as number
  }
  return at
}

const playersByObject = new WeakMap<
  SheetObject,
  Map<SequenceVariantId, Prism<SequenceClipPlayer | undefined>>
>()

function getClipPlayer(
  obj: SheetObject,
  variant: SequenceVariantId,
): SequenceClipPlayer | undefined {
  // Most objects have no clips. Don't set anything up for them.
  if (getClipsOfObject(obj, variant).length === 0) return undefined
  const {template} = obj
  let byVariant = playersByObject.get(obj)
  if (!byVariant) playersByObject.set(obj, (byVariant = new Map()))
  let playerD = byVariant.get(variant)
  if (!playerD) {
    playerD = prism(() => {
      const clips = getClipsOfObject(obj, variant)
      return createSequenceClipPlayer(
        val(template.configPointer),
        clips,
        clips.map(({clip}) =>
          readClipSourceTracks(template.project, clip.source),
        ),
        (path) => template.isNonSequencablePropPath(path),
        clips.map(({clip}) => {
          const found = getPathOfClip(obj, clip.source)
          if (!found) return undefined
          const sheet = found.object?.sheet ?? obj.sheet
          return {
            path: found.path,
            positionOf: (objectKey, position) => {
              const target = val(sheet.objectsP[objectKey as ObjectAddressKey])
              if (!target) return undefined
              return sheet === obj.sheet
                ? positionOfObjectAt(target, variant, position)
                : positionInValues(val(val(target.getValues(true))))
            },
          }
        }),
      )
    })
    byVariant.set(variant, playerD)
  }
  return val(playerD)
}

/** The keyframes a prop has of its own in a variant; `undefined` if none. */
function ownKeyframesOf(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
) {
  const trackId = getDeep(
    val(obj.template.getMapOfValidSequenceTracks_forStudio(variant)),
    path,
  )
  if (typeof trackId !== 'string') return undefined
  const trackVariant =
    obj.template.getSequenceVariantOwningTrack(
      trackId as SequenceTrackId,
      variant,
    ) ?? variant
  const track = getSequenceStateFromSheet(
    val(obj.template.pointerToSheetState),
    trackVariant,
  )?.tracksByObject[obj.address.objectKey]?.trackData[
    trackId as SequenceTrackId
  ]
  return track && isBasicKeyframedTrack(track) && track.keyframes.length > 0
    ? track.keyframes
    : undefined
}

/** What the clips do to one prop at a position of the sequence. */
export type PropClipEffect =
  /** The clip sets the value, whatever is underneath. */
  | {mode: 'replace'; clips: SequenceClip[]}
  /** `amount` is on top of the prop's own value. */
  | {mode: 'add'; clips: SequenceClip[]; amount: number}

export function getClipEffectOnProp(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
  position: number,
): PropClipEffect | undefined {
  if (!isBackstageLiteStudio()) {
    const player = getClipPlayer(obj, variant)
    const prop = player?.props.get(encodePathToProp(path))
    if (!player || !prop) return undefined

    const hasOwnKeyframes = ownKeyframesOf(obj, path, variant) !== undefined
    player.seek(position)
    const replacing =
      prop.replace.length > 0 && getReplacingClip(prop, hasOwnKeyframes)
    if (replacing) return {mode: 'replace', clips: [replacing.state.clip]}
    const adding = prop.add.filter(({state}) => state.phase !== 'before')
    return adding.length > 0
      ? {
          mode: 'add',
          clips: adding.map(({state}) => state.clip),
          amount: readAddedByClips(prop),
        }
      : undefined
  }
  return undefined
}

/**
 * The value of a prop at a position with its clips, as core works it out.
 * `readOwn` gives what is underneath them.
 */
export function readValueWithClips(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
  position: number,
  readOwn: () => unknown,
): unknown {
  const player = getClipPlayer(obj, variant)
  const prop = player?.props.get(encodePathToProp(path))
  if (!player || !prop) return readOwn()

  const hasOwnKeyframes = ownKeyframesOf(obj, path, variant) !== undefined
  player.seek(position)
  const replacing =
    prop.replace.length > 0 && getReplacingClip(prop, hasOwnKeyframes)
  const value = replacing ? replacing.read() : readOwn()
  if (prop.add.length === 0 || typeof value !== 'number') return value
  // `readOwn` may have moved the clips
  player.seek(position)
  return value + readAddedByClips(prop)
}

/** What a clip does to a prop at the playhead, for the prop's editor. */
export type PropClipNote = {
  mode: 'replace' | 'add'
  label: string
  /** What the clip plays, or the first of them. */
  source: SequenceClipSource
}

export function getPropClipNote(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): PropClipNote | undefined {
  if (!isBackstageLiteStudio()) {
    // Without clips, the editor must not depend on the playhead.
    if (getClipsOfObject(obj, variant).length === 0) return undefined
    const effect = getClipEffectOnProp(
      obj,
      path,
      variant,
      val(obj.sheet.getSequence(variant).positionPrism),
    )
    return (
      effect && {
        mode: effect.mode,
        label: describeClipEffect(effect),
        source: effect.clips[0].clip.source,
      }
    )
  }
  return undefined
}

/**
 * Whether a clip sets a prop's value, whatever is saved for it. Such a prop
 * can't be edited: the change wouldn't show.
 */
export const isDrivenByClip = (
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
  position: number,
): boolean =>
  getClipEffectOnProp(obj, path, variant, position)?.mode === 'replace'

/**
 * The props at and in `path` that can be edited: all but those that a clip
 * drives at the playhead, or that Studio Lite can't edit. Reactive.
 */
export function getEditableLeafPaths(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  path: PathToProp,
  variant: SequenceVariantId,
): PathToProp[] {
  const out: PathToProp[] = []
  for (const leaf of iteratePropType(propConfig, path)) {
    if (isPropConfigComposite(leaf.conf)) continue
    if (
      obj.template.isNonSequencablePropPath(leaf.path) ||
      (!isReadOnlyInLite(obj, leaf.path, variant) &&
        getPropClipNote(obj, leaf.path, variant)?.mode !== 'replace')
    ) {
      out.push(leaf.path)
    }
  }
  return out
}

/**
 * What `value` is without what `add` clips put on top of it: the value to save
 * for the object to show `value` at this position.
 */
export function withoutAddedByClips(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
  position: number,
  value: unknown,
): unknown {
  if (typeof value !== 'number') return value
  const effect = getClipEffectOnProp(obj, path, variant, position)
  return effect?.mode === 'add' && effect.amount !== 0
    ? // Without the noise of the subtraction, such as 0.30000000000000004
      parseFloat((value - effect.amount).toPrecision(12))
    : value
}

/** `Driven by clip: Camera moves / Orbit`, for a prop's tooltip. */
export function describeClipEffect({mode, clips}: PropClipEffect): string {
  const names = [...new Set(clips.map((c) => labelOfClipSource(c.clip.source)))]
  const noun = names.length === 1 ? 'clip' : 'clips'
  return mode === 'replace'
    ? `Driven by ${noun}: ${names.join(', ')}`
    : `Added to by ${noun}: ${names.join(', ')}`
}

// --- Sources ---------------------------------------------------------------

export type ClipSourceOption = {
  source: SequenceClipSource
  label: string
  /** It is the object itself: its own move, played again. */
  isSelf: boolean
  /** How many of its props the object has too. */
  propCount: number
  /** Of a path: how many points it has. */
  pointCount?: number
  /** Whether any of them is a number, which is all that `add` works with. */
  canAdd: boolean
  extent: SequenceClipRange
}

/** Sheets Studio adds for its extensions, which are not the person's content. */
const isInternalSheetId = (sheetId: string) =>
  isSharedSheetId(sheetId) || /^Extension[: ]/.test(sheetId)

/**
 * The animations in the project that an object can play: every object with
 * keyframes on a prop that this one has too, on the page or not. And every path,
 * for an object with a position.
 */
export function listClipSourceOptions(obj: SheetObject): ClipSourceOption[] {
  const options: ClipSourceOption[] = []
  for (const [sheetId, sheetState] of Object.entries(
    sheetsByIdOf(obj.template.project),
  )) {
    if (!sheetState || isInternalSheetId(sheetId)) continue
    const variants = new Set([
      DEFAULT_SEQUENCE_VARIANT,
      ...Object.keys(sheetState.sequencesById ?? {}),
    ])
    for (const variant of variants) {
      const sequence = getSequenceStateFromSheet(sheetState, variant)
      for (const [objectKey, objectTracks] of Object.entries(
        sequence?.tracksByObject ?? {},
      )) {
        const hasKeyframes = Object.values(objectTracks?.trackData ?? {}).some(
          (t) => t && isBasicKeyframedTrack(t) && t.keyframes.length > 0,
        )
        if (!hasKeyframes) continue
        const source: SequenceClipSource = {
          sheetId: sheetId as SheetId,
          objectKey: objectKey as ObjectAddressKey,
          ...(variant === DEFAULT_SEQUENCE_VARIANT ? {} : {variant}),
        }
        const tracks = listSequenceClipSourceTracks(sheetState, source)
        const matching = matchingTracks(obj, tracks)
        if (matching.length === 0) continue
        options.push({
          source,
          label: labelOfClipSource(source),
          isSelf:
            sheetId === obj.address.sheetId &&
            objectKey === obj.address.objectKey,
          propCount: matching.length,
          canAdd: matching.some((t) => t.conf.type === 'number'),
          extent: sequenceClipSourceExtent(tracks, source),
        })
      }
    }
  }
  const pathLeaves = pathLeavesOf(obj)
  if (pathLeaves.length > 0) {
    for (const {source, path} of listPathSources(obj.template.project)) {
      if (isInternalSheetId(source.sheetId)) continue
      options.push({
        source,
        label: labelOfClipSource(source),
        isSelf:
          source.sheetId === obj.address.sheetId &&
          source.objectKey === obj.address.objectKey,
        propCount: pathLeaves.length,
        pointCount: path.points.length,
        canAdd: true,
        extent: sequenceClipSourceExtent([], source),
      })
    }
  }
  return options.sort(
    (a, b) =>
      Number(a.isSelf) - Number(b.isSelf) || a.label.localeCompare(b.label),
  )
}

/** A sheet that another one could play a clip of. */
export type SheetClipOption = {
  source: SequenceClipSource
  sheetId: string
  length: number
  isPageMode: boolean
  /** It plays the other one already, so it can't be added. */
  isLoop: boolean
}

export const sourceOfSheetClip = (sheetId: string): SequenceClipSource => ({
  sheetId: sheetId as SheetId,
  objectKey: WHOLE_SHEET_KEY,
})

/** The other sheets of the project, on the page or only saved, by name. */
export function listSheetClipOptions(
  project: Project,
  sheetId: string,
): SheetClipOption[] {
  const sheetsById = sheetsByIdOf(project)
  const templates = val(project.sheetTemplatesP)
  return [...new Set([...Object.keys(templates), ...Object.keys(sheetsById)])]
    .filter(
      (id) =>
        id !== sheetId &&
        !isInternalSheetId(id) &&
        (!templates[id] || val(templates[id]!.visibleInOutlineP)),
    )
    .sort((a, b) => a.localeCompare(b))
    .map((id) => ({
      source: sourceOfSheetClip(id),
      sheetId: id,
      length: readSheetLength(project, id),
      isPageMode: !!templates[id]?.getInstances().some(isSheetInPageMode),
      isLoop: doesSheetContain(sheetsById, id, sheetId),
    }))
}

/** Whether an object has a prop that a source animates, or a path moves. */
export const canPlayClipSource = (
  obj: SheetObject,
  source: SequenceClipSource,
): boolean =>
  source.pathProp
    ? pathLeavesOf(obj).length > 0 && !!getPathOfClip(obj, source)
    : matchingTracks(obj, readClipSourceTracks(obj.template.project, source))
        .length > 0

// --- Uses ------------------------------------------------------------------

/** A clip somewhere in the project. */
export type ClipUse = {
  sheetId: SheetId
  objectKey: ObjectAddressKey
  variant: SequenceVariantId
  trackId: SequenceTrackId
  clip: SequenceClipTrack
}

const usesBySheetState = new WeakMap<SheetState_Historic, ClipUse[]>()

function clipsOnSheet(
  sheetId: SheetId,
  sheetState: SheetState_Historic,
): ClipUse[] {
  const known = usesBySheetState.get(sheetState)
  if (known) return known
  const uses: ClipUse[] = []
  const variants = new Set([
    DEFAULT_SEQUENCE_VARIANT,
    ...Object.keys(sheetState.sequencesById ?? {}),
  ])
  for (const variant of variants) {
    const sequence = getSequenceStateFromSheet(sheetState, variant)
    for (const [objectKey, tracks] of Object.entries(
      sequence?.tracksByObject ?? {},
    )) {
      for (const [trackId, track] of Object.entries(tracks?.trackData ?? {})) {
        if (!track || !isSequenceClipTrack(track)) continue
        uses.push({
          sheetId,
          objectKey: objectKey as ObjectAddressKey,
          variant,
          trackId: trackId as SequenceTrackId,
          clip: track,
        })
      }
    }
  }
  usesBySheetState.set(sheetState, uses)
  return uses
}

/** Every animation clip in a project's state. */
export function listClipUses(sheetsById: SheetsById): ClipUse[] {
  return Object.entries(sheetsById).flatMap(([sheetId, sheetState]) =>
    sheetState ? clipsOnSheet(sheetId as SheetId, sheetState) : [],
  )
}

/** The clips that play an object's keyframes or path, in any of its variants. */
export function getClipsPlayingObject(
  project: Project,
  {sheetId, objectKey}: {sheetId: string; objectKey: string},
): ClipUse[] {
  if (isBackstageLiteStudio()) return []
  return listClipUses(sheetsByIdOf(project)).filter(
    ({clip: {source}}) =>
      source.sheetId === sheetId && source.objectKey === objectKey,
  )
}

export const pluralClips = (n: number) => `${n} clip${n === 1 ? '' : 's'}`

/** Where clips are, for a tooltip or message: `Scene B / Camera, Scene C / Box`. */
export function describeClipUses(uses: ReadonlyArray<ClipUse>, max = 4) {
  const places = [...new Set(uses.map(labelOfAddress))]
  const rest = places.length - max
  return places.slice(0, max).join(', ') + (rest > 0 ? ` and ${rest} more` : '')
}
