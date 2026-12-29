/**
 * Clips that play a whole sheet's sequence on another sheet's (the parent's):
 * which there are, and where they put the playhead of the sheet they play. Pure
 * functions of the saved state. See "Whole-sheet clips" in
 * `planning/object-model.md` for the rules.
 */
import type {
  SequenceClipTrack,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  isWholeSheetKey,
  WHOLE_SHEET_KEY,
} from '@unseenco/backstage-shared/utils/wholeSheet'
import {listSequenceClips, sequenceClipSourcePosition} from './sequenceClips'
import type {SequenceClip, SequenceClipRange} from './sequenceClips'
import {isSequenceClipTrack} from './trackData'
import type {SequenceVariantId} from './sequenceVariants'

type SheetsById = Partial<Record<string, SheetState_Historic>>

export const isSheetClip = (clip: Pick<SequenceClipTrack, 'source'>): boolean =>
  isWholeSheetKey(clip.source.objectKey)

/** The clips of whole sheets on a sheet, by start. */
export const listSheetClips = (
  sheetState: SheetState_Historic | undefined,
  variant: SequenceVariantId,
): SequenceClip[] =>
  listSequenceClips(sheetState, variant, WHOLE_SHEET_KEY).filter(({clip}) =>
    isSheetClip(clip),
  )

const childrenBySheetState = new WeakMap<SheetState_Historic, Set<string>>()

/** The sheets that a sheet has clips of, in any variant. */
function childSheetIds(sheetState: SheetState_Historic): Set<string> {
  let children = childrenBySheetState.get(sheetState)
  if (children) return children
  children = new Set()
  for (const sequence of [
    sheetState.sequence,
    ...Object.values(sheetState.sequencesById ?? {}),
  ]) {
    const tracks = sequence?.tracksByObject?.[WHOLE_SHEET_KEY]?.trackData ?? {}
    for (const track of Object.values(tracks)) {
      if (track && isSequenceClipTrack(track) && isSheetClip(track)) {
        children.add(track.source.sheetId)
      }
    }
  }
  childrenBySheetState.set(sheetState, children)
  return children
}

/** Whether a sheet is another one, or plays it directly or through others. */
export function doesSheetContain(
  sheetsById: SheetsById,
  sheetId: string,
  otherId: string,
): boolean {
  const seen = new Set<string>()
  const toVisit = [sheetId]
  while (toVisit.length > 0) {
    const id = toVisit.pop()!
    if (id === otherId) return true
    if (seen.has(id)) continue
    seen.add(id)
    const state = sheetsById[id]
    if (state) toVisit.push(...childSheetIds(state))
  }
  return false
}

const parentsByState = new WeakMap<object, Map<string, string[]>>()

/**
 * The sheets with a clip of this one, by name. Leaves out clips that are part of
 * a loop, which merging two versions can make.
 */
export function listParentSheetIds(
  sheetsById: SheetsById | undefined,
  sheetId: string,
): readonly string[] {
  if (!sheetsById) return []
  let parents = parentsByState.get(sheetsById)
  if (!parents) {
    parents = new Map()
    for (const parentId of Object.keys(sheetsById).sort()) {
      const state = sheetsById[parentId]
      if (!state) continue
      for (const childId of childSheetIds(state)) {
        if (doesSheetContain(sheetsById, childId, parentId)) continue
        const known = parents.get(childId)
        if (known) known.push(parentId)
        else parents.set(childId, [parentId])
      }
    }
    parentsByState.set(sheetsById, parents)
  }
  return parents.get(sheetId) ?? []
}

/** The part of a sheet's sequence that a clip plays. */
export const sheetClipRange = (
  {
    sourceStart,
    sourceEnd,
  }: Pick<SequenceClipTrack, 'sourceStart' | 'sourceEnd'>,
  /** Of the sequence it plays. */
  length: number,
): SequenceClipRange => ({from: sourceStart ?? 0, to: sourceEnd ?? length})

/**
 * Where clips of one sheet put its playhead, when their own sequence is at
 * `position`. `undefined` before the first clip. In a gap, and after the last
 * one, that is where the clip that ended last left it.
 */
export function readSheetClips(
  /** By start. */
  clips: ReadonlyArray<Pick<SequenceClip, 'clip'>>,
  position: number,
  /** Of the sequence they play. */
  length: number,
): number | undefined {
  let playing: SequenceClipTrack | undefined
  let ended: SequenceClipTrack | undefined
  const endOf = (clip: SequenceClipTrack) => clip.start + clip.duration
  for (const {clip} of clips) {
    if (position < clip.start) continue
    if (position <= endOf(clip)) playing = clip
    else if (!ended || endOf(clip) >= endOf(ended)) ended = clip
  }
  const clip = playing ?? ended
  if (!clip) return undefined
  return Math.min(
    sequenceClipSourcePosition(clip, sheetClipRange(clip, length), position),
    length,
  )
}
