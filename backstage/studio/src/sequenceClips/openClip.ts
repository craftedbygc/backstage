/**
 * The clip whose source is unfolded in the sequencer: its keyframes show under
 * the clip, on the clip's own timeline, so they can be edited while what plays
 * them is previewed. One at a time, and not saved.
 */
import type {SequenceClipSource} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type Project from '@unseenco/backstage/projects/Project'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import {
  sequenceClipRange,
  sequenceClipTimeMap,
  sourceToClipTime,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {
  SequenceClip,
  SequenceClipTimeMap,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {SheetInstanceId} from '@unseenco/backstage-shared/utils/ids'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {syncPageScrollToSequencePosition} from '@unseenco/backstage/studio/sheets/syncPageScrollToSequencePosition'
import {clamp} from 'lodash-es'
import {getClipsOfObject, readClipSourceTracks} from './clipModel'
import type {ClipUse} from './clipModel'

type OpenClip = {
  /** The object the clip is on. */
  host: SheetObject
  clip: SequenceClip
  /** The object whose keyframes it plays, on another sheet. */
  sourceObject: SheetObject
}

const openClipA = new Atom<
  {host: SheetObject; trackId: SequenceClip['trackId']} | undefined
>(undefined)

/** The live object at an address of the project, if it is on the page. */
function findObject(
  project: Project,
  {sheetId, objectKey}: Pick<SequenceClipSource, 'sheetId' | 'objectKey'>,
  preferredInstance: SheetInstanceId,
): SheetObject | undefined {
  const sheets = val(project.sheetTemplatesP)[sheetId]?.getInstances() ?? []
  const byId = (id: string) =>
    sheets.find((s) => s.address.sheetInstanceId === id)
  const sheet: Sheet | undefined =
    byId(preferredInstance) ?? byId('default') ?? sheets[0]
  return sheet && val(sheet.objectsP[objectKey])
}

/** The object whose keyframes a clip plays, if it is on the page. */
export const findClipSourceObject = (
  host: SheetObject,
  source: SequenceClipSource,
): SheetObject | undefined =>
  findObject(host.template.project, source, host.sheet.address.sheetInstanceId)

/**
 * Whether a clip's source can unfold under it. On the clip's own sheet there is
 * no need: its keyframes are in the same sequencer already.
 */
export const canUnfoldClip = (
  host: SheetObject,
  source: SequenceClipSource,
): boolean => {
  const sourceObject = findClipSourceObject(host, source)
  return !!sourceObject && sourceObject.sheet !== host.sheet
}

const openClipD = prism((): OpenClip | undefined => {
  const open = val(openClipA.pointer)
  if (!open) return undefined
  const {host, trackId} = open
  const clip = getClipsOfObject(
    host,
    isSheetPropsObjectKey(host.address.objectKey)
      ? DEFAULT_SEQUENCE_VARIANT
      : getStudioActiveSequenceVariant(host.sheet.address),
  ).find((c) => c.trackId === trackId)
  if (!clip) return undefined
  const {source} = clip.clip
  const sourceObject = findClipSourceObject(host, source)
  if (
    !sourceObject ||
    sourceObject.sheet === host.sheet ||
    // Studio shows and edits one variant of a sheet at a time
    getStudioActiveSequenceVariant(sourceObject.sheet.address) !==
      (source.variant ?? DEFAULT_SEQUENCE_VARIANT)
  ) {
    return undefined
  }
  return {host, clip, sourceObject}
})

/** Reactive: call it in a prism. */
export const getOpenClip = (): OpenClip | undefined => val(openClipD)

export const closeOpenClip = (): void => openClipA.set(undefined)

const toRevealA = new Atom(false)

/** Whether the sequencer still has to scroll to the open clip. Reactive. */
export const isClipToBeRevealed = (): boolean => val(toRevealA.pointer)

export const clipRevealed = (): void => toRevealA.set(false)

export function openClip(
  host: SheetObject,
  clip: Pick<ClipUse, 'trackId' | 'clip'>,
) {
  const {source} = clip.clip
  const sourceObject = findClipSourceObject(host, source)
  if (!sourceObject) return
  const {address} = sourceObject.sheet
  const variant = source.variant ?? DEFAULT_SEQUENCE_VARIANT
  if (getStudioActiveSequenceVariant(address) !== variant) {
    setStudioActiveSequenceVariant(address, variant)
  }
  openClipA.set({host, trackId: clip.trackId})
}

export function toggleOpenClip(host: SheetObject, clip: SequenceClip): void {
  const open = getOpenClip()
  if (open?.host === host && open.clip.trackId === clip.trackId) {
    closeOpenClip()
  } else {
    openClip(host, clip)
  }
}

/** How a clip's time runs against its source's. Reactive. */
export function getClipTimeMap(
  host: SheetObject,
  {clip}: Pick<SequenceClip, 'clip'>,
): SequenceClipTimeMap {
  return sequenceClipTimeMap(
    clip,
    sequenceClipRange(
      clip,
      readClipSourceTracks(host.template.project, clip.source),
    ),
    // Only a looping clip depends on the playhead
    clip.cycleDuration
      ? val(getStudioSequence(host.sheet).positionPrism)
      : clip.start,
  )
}

/** The object a clip is on, if it is on the page. */
export const findObjectOfClipUse = (
  sourceObject: SheetObject,
  use: ClipUse,
): SheetObject | undefined =>
  findObject(
    sourceObject.template.project,
    use,
    sourceObject.sheet.address.sheetInstanceId,
  )

/**
 * Goes to a clip in the sequencer, with its source unfolded. A playhead outside
 * the clip moves into it, so that edits of the source show on the page.
 */
export function showClipUse(host: SheetObject, use: ClipUse): void {
  getStudio().transaction(({stateEditors}) => {
    const {address} = host.sheet
    if (!isSheetPropsObjectKey(host.address.objectKey)) {
      setStudioActiveSequenceVariant(address, use.variant, stateEditors)
    }
    stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId.sequence.sequenceEditorCollapsableItems.set(
      {
        ...address,
        studioSheetItemKey: createStudioSheetItemKey.forSheetObject(host),
        isCollapsed: false,
      },
    )
    stateEditors.studio.historic.panels.outline.selection.set([host])
  })
  openClip(host, use)
  toRevealA.set(true)

  const {clip} = use
  const end = clip.start + clip.duration
  const sequence = getStudioSequence(host.sheet)
  const sourceObject = findClipSourceObject(host, clip.source)
  if (!sourceObject) return
  if (sequence.position < clip.start || sequence.position > end) {
    const {position} = getStudioSequence(sourceObject.sheet)
    sequence.position = clamp(
      sourceToClipTime(getClipTimeMap(host, use), position),
      clip.start,
      end,
    )
    syncPageScrollToSequencePosition(host.sheet)
  }
}
