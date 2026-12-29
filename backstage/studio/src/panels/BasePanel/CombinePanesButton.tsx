import React from 'react'
import {usePrism} from '@unseenco/backstage/react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import CombinePanes from '@unseenco/backstage/studio/uiComponents/icons/CombinePanes'
import {usePanel} from './BasePanel'
import type {PanelStuff} from './BasePanel'
import {combinePanes, panesToCombine} from './mergedPanes'

/** In a floating pane's bar, while there are others to merge into it. */
const CombinePanesButton: React.FC = () => {
  // There's none where a pane's content is rendered by itself, as in tests.
  const panel = usePanel() as PanelStuff | null
  return panel?.isFloating ? <ButtonOf panel={panel} /> : null
}

const ButtonOf: React.FC<{panel: PanelStuff}> = ({panel}) => {
  const {panelId} = panel
  const canCombine = usePrism(
    () => panesToCombine(panelId).length > 0,
    [panelId],
  )
  if (!canCombine) return null

  return (
    <Tooltip content="Combine all panes">
      <IconButton
        size="sm"
        label="Combine all panes"
        onClick={() => combinePanes(panel)}
      >
        <CombinePanes />
      </IconButton>
    </Tooltip>
  )
}

export default CombinePanesButton
