import {toggleVersionsPanel} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceEditorAggregateViewModel} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/sequenceEditorAggregateViewModel'

/** A click on an object in the sequencer: also brings Details back. */
export function selectSheetObjectInOutline(sheetObject: SheetObject) {
  toggleVersionsPanel(false)
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.historic.panels.outline.selection.set([sheetObject])
  })
}

/** Leaves a selection that has it as it is. */
export function selectSheetObjectUnlessSelected(sheetObject: SheetObject) {
  if (getOutlineSelection().includes(sheetObject)) {
    toggleVersionsPanel(false)
    return
  }
  selectSheetObjectInOutline(sheetObject)
}

export function selectSheetObjectInOutlineForAggregateViewModel(
  viewModel: SequenceEditorAggregateViewModel,
) {
  if (
    viewModel.type === 'sheetObject' ||
    viewModel.type === 'propWithChildren'
  ) {
    selectSheetObjectInOutline(viewModel.sheetObject)
  }
}
