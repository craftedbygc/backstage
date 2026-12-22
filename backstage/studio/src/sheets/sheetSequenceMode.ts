import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'

export function isSheetInPageMode(sheet: Sheet | undefined): boolean {
  if (!sheet) return false
  return val(sheet.sequenceModeP) === 'page'
}
