import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import * as detail from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import * as outline from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import * as sequencer from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {paneDefaultPosition, paneMinSize} from './extensionPanePosition'
import {extensionPaneOf} from './mergedPanes'
import {outlinePanelId, sequencerPanelId} from './mergedPanesState'

type PanelLayout = {
  minDims: {width: number; height: number}
  /** Where it floats until it's moved. */
  defaultPosition: PanelPosition
}

/** The smallest size and default place of any pane that can be merged. */
export function panelLayout(panelId: UIPanelId): PanelLayout {
  const pane = extensionPaneOf(panelId)
  if (pane) {
    return {
      minDims: paneMinSize(pane.definition),
      defaultPosition: paneDefaultPosition(pane.definition, pane.cascade),
    }
  }
  if (panelId === outlinePanelId) {
    const {minDims, defaultPosition} = outline
    return {minDims, defaultPosition}
  }
  if (!isBackstageLiteStudio()) {
    if (panelId === sequencerPanelId) {
      const {minDims, defaultPosition} = sequencer
      return {minDims, defaultPosition}
    }
  }
  const {minDims, defaultPosition} = detail
  return {minDims, defaultPosition}
}
