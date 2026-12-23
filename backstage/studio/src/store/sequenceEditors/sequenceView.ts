/**
 * Edits how the sequence editor shows a sheet's sequence (focus range, zoom,
 * looping, folded rows). Studio Lite is built without this module.
 */
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import {pointableSetUtil} from '@unseenco/backstage-shared/utils/PointableSet'
import type {IRange} from '@unseenco/backstage-shared/utils/types'
import {stateEditors} from '@unseenco/backstage/studio/store/stateEditors'

export function _ensure(p: WithoutSheetInstance<SheetAddress>) {
  const sheetState =
    stateEditors.studio.ahistoric.projects.stateByProjectId.stateBySheetId._ensure(
      p,
    )
  sheetState.sequence ??= {}
  return sheetState.sequence
}

export const focusRange = {
  set(
    p: WithoutSheetInstance<SheetAddress> & {range: IRange; enabled: boolean},
  ) {
    _ensure(p).focusRange = {range: p.range, enabled: p.enabled}
  },
  unset(p: WithoutSheetInstance<SheetAddress>) {
    _ensure(p).focusRange = undefined
  },
}

export function setLooping(
  p: WithoutSheetInstance<SheetAddress> & {looping: boolean},
) {
  _ensure(p).looping = p.looping
}

export const clippedSpaceRange = {
  set(p: WithoutSheetInstance<SheetAddress> & {range: IRange}) {
    _ensure(p).clippedSpaceRange = {...p.range}
  },
}

export const sequenceEditorCollapsableItems = {
  set(
    p: WithoutSheetInstance<SheetAddress> & {
      studioSheetItemKey: StudioSheetItemKey
      isCollapsed: boolean
    },
  ) {
    const collapsableSet = (_ensure(p).collapsableItems ??=
      pointableSetUtil.create())
    Object.assign(
      collapsableSet,
      pointableSetUtil.add(collapsableSet, p.studioSheetItemKey, {
        isCollapsed: p.isCollapsed,
      }),
    )
  },
}
