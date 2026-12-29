import type {ObjectAddressKey} from './ids'

/**
 * Reserved object key that stands for a sheet as a whole. The clips that play
 * another sheet's sequence are saved under it, and it is the `objectKey` of
 * their source. No object has it.
 */
export const WHOLE_SHEET_KEY = '__backstage_whole_sheet__' as ObjectAddressKey

export const isWholeSheetKey = (objectKey: string): boolean =>
  objectKey === WHOLE_SHEET_KEY
