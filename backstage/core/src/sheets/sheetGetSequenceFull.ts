import Sequence from '@unseenco/backstage/sequences/Sequence'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getSequenceStateFromSheet} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type Sheet from './Sheet'
import {holdSheetsPlayedBy} from '@unseenco/backstage/sequences/sheetClipPlayback'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import SheetObjectTemplate from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import {compound} from '@unseenco/backstage/propTypes'
import {WHOLE_SHEET_KEY} from '@unseenco/backstage-shared/utils/wholeSheet'
import {prism, val} from '@unseenco/backstage/dataverse'
import {isInteger} from 'lodash-es'
import {
  PAGE_MODE_SEQUENCE_LENGTH,
  PAGE_MODE_SUB_UNITS_PER_UNIT,
} from '@unseenco/backstage/sheets/sheetSequenceMode'

const sanitizeSequenceLength = (len: number | undefined): number =>
  typeof len === 'number' && isFinite(len) && len > 0 ? len : 10

const sanitizeSequenceSubUnitsPerUnit = (subs: number | undefined): number =>
  typeof subs === 'number' && isInteger(subs) && subs > 0 ? subs : 60

export function getOrCreateFullSequence(
  sheet: Sheet,
  sequences: Record<string, Sequence>,
  variantId: SequenceVariantId,
): Sequence {
  if (!sequences[variantId]) {
    const lengthD = prism(() => {
      if (val(sheet.sequenceModeP) === 'page') {
        return PAGE_MODE_SEQUENCE_LENGTH
      }
      const sheetState = val(
        sheet.project.pointers.historic.sheetsById[sheet.address.sheetId],
      )
      const unsanitized = getSequenceStateFromSheet(
        sheetState,
        variantId,
      )?.length
      return sanitizeSequenceLength(unsanitized)
    })

    const subUnitsPerUnitD = prism(() => {
      if (val(sheet.sequenceModeP) === 'page') {
        return PAGE_MODE_SUB_UNITS_PER_UNIT
      }
      const sheetState = val(
        sheet.project.pointers.historic.sheetsById[sheet.address.sheetId],
      )
      const unsanitized = getSequenceStateFromSheet(
        sheetState,
        variantId,
      )?.subUnitsPerUnit
      return sanitizeSequenceSubUnitsPerUnit(unsanitized)
    })

    sequences[variantId] = new Sequence(
      sheet.template.project,
      sheet,
      lengthD,
      subUnitsPerUnitD,
      variantId,
    )
  }
  return sequences[variantId]!
}

const wholeSheetObjects = new WeakMap<Sheet, SheetObject>()

/** See `Sheet.getWholeSheetObject`. */
export function getOrCreateWholeSheetObject(sheet: Sheet): SheetObject {
  let object = wholeSheetObjects.get(sheet)
  if (!object) {
    const config = compound({})
    // Not `sheet.template.getObjectTemplate`, which would list it
    object = new SheetObjectTemplate(
      sheet.template,
      WHOLE_SHEET_KEY,
      null,
      config,
    ).createInstance(sheet, null, config)
    wholeSheetObjects.set(sheet, object)
  }
  return object
}

/** Stops a sheet's sequences and what listens to them, for when it is unloaded. */
export function stopFullSequences(
  sheet: Sheet,
  sequences: Record<string, Sequence>,
): void {
  for (const sequence of Object.values(sequences)) {
    sequence.pause()
    sequence.listeners.end()
  }
  holdSheetsPlayedBy(sheet)
}
