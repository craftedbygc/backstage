/**
 * Clips of whole sheets, played: a sequence whose sheet is on another sheet's
 * timeline can be moved by that one. See "Whole-sheet clips" in
 * `planning/object-model.md` for the rules.
 */
import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {
  listParentSheetIds,
  listSheetClips,
  readSheetClips,
} from '@unseenco/backstage-shared/sequence/sheetClips'
import {findSheetInstance} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'
import type Sequence from './Sequence'

/** The playhead of a sequence, as another sheet's clips place it. */
export type DrivenPlayhead = {
  position: number
  /** When the sequence that places it was set in motion. */
  movedAt: number
  /** The sheet that places it. */
  parent: Sheet
}

/**
 * Where another sheet's clips have the playhead of a sequence. `undefined` when
 * the sequence was moved later than all of them, or none has got to its clip.
 */
export function getDrivenPlayhead(
  sequence: Sequence,
): Prism<DrivenPlayhead | undefined> {
  const sheet = sequence._sheet
  const {project, template} = sheet
  const {sheetId} = template.address

  return prism(() => {
    const sheetsById = val(project.pointers.historic.sheetsById)
    const parentIds = listParentSheetIds(sheetsById, sheetId)
    if (parentIds.length === 0) return undefined

    const ownMovedAt = val(sequence.ownMovedAtP)
    let latest: DrivenPlayhead | undefined
    for (const parentId of parentIds) {
      const parentTemplate = val(project.sheetTemplatesP)[parentId]
      if (!parentTemplate) continue
      for (const parent of Object.values(val(parentTemplate.instancesP))) {
        if (
          !parent ||
          findSheetInstance(template, parent.instanceId) !== sheet
        ) {
          continue
        }
        const variant = val(parent.effectiveActiveSequenceVariantD)
        const parentSequence = parent.getSequence(variant)
        const position = readSheetClips(
          listSheetClips(sheetsById?.[parentId as SheetId], variant).filter(
            ({clip}) => clip.source.sheetId === sheetId,
          ),
          val(parentSequence.positionPrism),
          val(sequence._lengthD),
        )
        if (position === undefined) continue
        const movedAt = val(parentSequence.movedAtD)
        if (movedAt >= ownMovedAt && !(latest && latest.movedAt >= movedAt)) {
          latest = {position, movedAt, parent}
        }
      }
    }
    return latest
  })
}

/**
 * Leaves the sheets that `parent` moves where they are, for when it is unloaded.
 * One that also plays by itself goes on with that.
 */
export function holdSheetsPlayedBy(parent: Sheet): void {
  const {project} = parent
  const sheetsById = val(project.pointers.historic.sheetsById)
  const variant = parent.effectiveActiveSequenceVariantD.getValue()
  for (const {clip} of listSheetClips(
    sheetsById?.[parent.address.sheetId],
    variant,
  )) {
    const template = val(project.sheetTemplatesP)[clip.source.sheetId]
    const played = template && findSheetInstance(template, parent.instanceId)
    played
      ?.getSequence(played.effectiveActiveSequenceVariantD.getValue())
      .holdIfPlayedBy(parent)
  }
}
