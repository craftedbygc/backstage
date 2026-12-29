/** Adding and changing animation clips. */
import type {
  SequenceClipSource,
  SequenceClipTrack,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'
import type {
  SequenceClip,
  SequenceClipRange,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  DEFAULT_SEQUENCE_VARIANT,
  isObjectAssignedToSequenceVariant,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {notify} from '@unseenco/backstage-shared/notify'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import {doesSheetContain} from '@unseenco/backstage-shared/sequence/sheetClips'
import {findSheetInstance} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import {
  labelOfClipSource,
  readClipSourceExtent,
  sourceOfSheetClip,
} from './clipModel'
import {closeOpenClip, findClipSourceObject} from './openClip'

const MIN_CLIP_DURATION = 0.01

/** Where a clip is saved, for the state editors. */
export type ClipAddress = SheetObject['address'] & {
  trackId: SequenceClip['trackId']
  sequenceVariant: string
}

export const addressOfClip = (
  obj: SheetObject,
  {trackId, trackVariant}: Pick<SequenceClip, 'trackId' | 'trackVariant'>,
): ClipAddress => ({...obj.address, trackId, sequenceVariant: trackVariant})

/** Changes a clip, wherever it is saved. `undefined` removes an optional field. */
export function editClip(
  {stateEditors}: ITransactionPrivateApi,
  address: ClipAddress,
  patch: Partial<Omit<SequenceClipTrack, 'type'>>,
): void {
  stateEditors.coreByProject.historic.sheetsById.sequence.updateSequenceClipTrack(
    {...address, patch},
  )
}

/**
 * Gives the variant its own version of the object, as "Override in variant" in
 * the outline does, so a clip added to it comes on top of the inherited ones.
 */
function ensureObjectInVariant(
  api: ITransactionPrivateApi,
  obj: SheetObject,
  variant: string,
) {
  const {projectId, sheetId, objectKey} = obj.address
  if (
    isSheetPropsObjectKey(objectKey) ||
    isObjectAssignedToSequenceVariant(
      // Not from the store: a transaction runs again when it's committed, and
      // the store has its first run by then.
      api.drafts.historic.coreByProject[projectId]?.sheetsById[sheetId],
      variant,
      objectKey,
    )
  ) {
    return
  }
  api.stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.addVariantObjectOverride(
    {...obj.address, variant},
  )
}

/** Whether a sheet's positions are percentages of the page. Seconds if it isn't on the page. */
export function isPageModeSheet(obj: SheetObject, sheetId: string): boolean {
  const template = val(obj.template.project.sheetTemplatesP)[sheetId]
  return !!template?.getInstances().some((s) => isSheetInPageMode(s))
}

/**
 * How long a new clip is: as long as its source, so it plays at the same speed.
 * Between seconds and page percentages that means nothing, so there it is a
 * quarter of the sequence. A path takes the rest of the sequence, or a quarter
 * when there's less left.
 */
export function defaultClipTiming(
  sheet: Sheet,
  extent: SequenceClipRange,
  start: number,
  /** Whether the source's positions are what the sheet's are. A path has none. */
  units: 'same' | 'other' | 'path',
): {start: number; duration: number} {
  const {length} = getStudioSequence(sheet)
  const natural = extent.to - extent.from
  const duration =
    units === 'path'
      ? Math.max(length - start, length / 4)
      : units === 'other'
        ? length / 4
        : natural > 0
          ? natural
          : Math.min(1, length)
  // A page can't get longer. A timeline does, to fit the clip.
  if (!isSheetInPageMode(sheet)) return {start, duration}
  const fitting = Math.min(duration, length)
  return {
    start: Math.max(0, Math.min(start, length - fitting)),
    duration: fitting,
  }
}

/** How the positions of a source compare to those of the sheet an object is on. */
export const unitsOfClipSource = (
  obj: SheetObject,
  source: SequenceClipSource,
): 'same' | 'other' | 'path' =>
  source.pathProp
    ? 'path'
    : isPageModeSheet(obj, source.sheetId) === isSheetInPageMode(obj.sheet)
      ? 'same'
      : 'other'

/** A clip of the whole source, for the state editors. */
export function planClip(
  obj: SheetObject,
  source: SequenceClipSource,
  opts: {start: number; mode?: SequenceClipTrack['mode']},
): Omit<SequenceClipTrack, 'type'> {
  const extent = readClipSourceExtent(obj.template.project, source)
  return {
    source,
    ...defaultClipTiming(
      obj.sheet,
      extent,
      opts.start,
      unitsOfClipSource(obj, source),
    ),
    // A path is always whole, whatever its points
    ...(!source.pathProp && {sourceStart: extent.from, sourceEnd: extent.to}),
    mode: opts.mode,
  }
}

export function addClipInTransaction(
  api: ITransactionPrivateApi,
  obj: SheetObject,
  clip: Omit<SequenceClipTrack, 'type'>,
  variant: string,
  trackId?: SequenceClip['trackId'],
) {
  ensureObjectInVariant(api, obj, variant)
  return api.stateEditors.coreByProject.historic.sheetsById.sequence.addSequenceClipTrack(
    {
      ...obj.address,
      clip,
      trackId,
      sequenceVariant: variant,
    },
  )
}

/**
 * Adds a clip of `source` to each object, at the playhead, as one undo step.
 * With `stagger`, each starts that much later than the one before.
 */
export function addClipsAtPlayhead(
  objects: ReadonlyArray<SheetObject>,
  source: SequenceClipSource,
  opts: {mode?: SequenceClipTrack['mode']; stagger?: number} = {},
): void {
  const clips = objects.map((obj, i) => ({
    obj,
    variant: getStudioActiveSequenceVariant(obj.sheet.address),
    clip: planClip(obj, source, {
      start: getStudioSequence(obj.sheet).position + i * (opts.stagger ?? 0),
      mode: opts.mode,
    }),
  }))
  getStudio().transaction((api) => {
    for (const {obj, clip, variant} of clips) {
      addClipInTransaction(api, obj, clip, variant)
    }
  })
}

/**
 * Adds a clip of another sheet's whole sequence at the playhead. Does nothing
 * when that sheet plays this one, as neither could be worked out then.
 */
export function addSheetClipAtPlayhead(sheet: Sheet, childId: string): void {
  const {projectId, sheetId} = sheet.address
  const host = sheet.getWholeSheetObject()
  const sheetsById = val(
    getStudio().atomP.historic.coreByProject[projectId].sheetsById,
  )
  if (!host || doesSheetContain(sheetsById, childId, sheetId)) return
  addClipsAtPlayhead([host], sourceOfSheetClip(childId))
  // So the sheet it plays follows it from now on, wherever that was before
  getStudioSequence(sheet).takeOver()
}

export function removeClip(obj: SheetObject, clip: SequenceClip): void {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.coreByProject.historic.sheetsById.sequence.deleteSequenceClipTrack(
      addressOfClip(obj, clip),
    )
  })
}

/**
 * Cuts one end of a clip off, or uncovers more of its source, without changing
 * its speed: `edge` moves to `position` on the sequence. A looping clip is only
 * cut at a whole number of cycles by its trim fields, so this leaves it alone.
 */
export function trimClip(
  {start, duration}: Pick<SequenceClipTrack, 'start' | 'duration'>,
  {from, to}: SequenceClipRange,
  edge: 'start' | 'end',
  position: number,
): Required<
  Pick<SequenceClipTrack, 'start' | 'duration' | 'sourceStart' | 'sourceEnd'>
> {
  const end = start + duration
  /** Source units per unit of the clip's sequence. */
  const speed = (to - from) / duration
  if (edge === 'end') {
    const newEnd = Math.max(position, start + MIN_CLIP_DURATION)
    return {
      start,
      duration: newEnd - start,
      sourceStart: from,
      sourceEnd: from + (newEnd - start) * speed,
    }
  }
  // The source has nothing before its position 0
  const earliest = speed > 0 ? Math.max(0, start - from / speed) : 0
  const newStart = Math.min(
    Math.max(position, earliest),
    end - MIN_CLIP_DURATION,
  )
  return {
    start: newStart,
    duration: end - newStart,
    sourceStart: Math.max(0, from + (newStart - start) * speed),
    sourceEnd: to,
  }
}

/**
 * Plays another part of the source at the same speed: the clip gets longer or
 * shorter with it. A looping clip keeps its number of cycles.
 */
export function withSourceRange(
  clip: Pick<SequenceClipTrack, 'duration' | 'cycleDuration'>,
  current: SequenceClipRange,
  next: SequenceClipRange,
): Pick<
  SequenceClipTrack,
  'duration' | 'cycleDuration' | 'sourceStart' | 'sourceEnd'
> {
  const {from, to} = next
  const ratio =
    current.to > current.from ? (to - from) / (current.to - current.from) : 1
  const scale = (v: number) => Math.max(v * ratio, MIN_CLIP_DURATION)
  return {
    duration: scale(clip.duration),
    cycleDuration: clip.cycleDuration && scale(clip.cycleDuration),
    sourceStart: from,
    sourceEnd: to,
  }
}

function openSheet({project, instanceId}: Sheet, sheetId: string) {
  const template = val(project.sheetTemplatesP)[sheetId]
  const sheet = template && findSheetInstance(template, instanceId)
  if (!sheet) {
    notify.info(
      `${sheetId} is not on this page`,
      'To see or edit it, open a page that creates this sheet.',
    )
    return
  }
  closeOpenClip()
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.historic.panels.outline.selection.set([sheet])
  })
}

/** Selects what a clip plays, which shows its timeline too. */
export function openClipSource(
  obj: SheetObject,
  source: SequenceClipSource,
): void {
  if (isWholeSheetKey(source.objectKey)) {
    openSheet(obj.sheet, source.sheetId)
    return
  }
  const sourceObject = findClipSourceObject(obj, source)
  if (!sourceObject) {
    notify.info(
      `${labelOfClipSource(source)} is not on this page`,
      'The clip still plays, from the saved animation. To edit it, open a page that creates this object.',
    )
    return
  }
  closeOpenClip()
  getStudio().transaction(({stateEditors}) => {
    if (!source.pathProp) {
      setStudioActiveSequenceVariant(
        sourceObject.sheet.address,
        source.variant ?? DEFAULT_SEQUENCE_VARIANT,
        stateEditors,
      )
    }
    stateEditors.studio.historic.panels.outline.selection.set([sourceObject])
  })
}
