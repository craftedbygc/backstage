import React from 'react'
import {createPaneFilter} from '@unseenco/backstage/studio/panels/paneFilter'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {addSheetClipRequest} from '@unseenco/backstage/studio/sequenceClips/addClipRequest'
import {Plus} from '@unseenco/backstage/studio/uiComponents/icons'
import styles from './SequenceEditorPanel.module.css'

const filter = createPaneFilter({
  label: 'Filter objects',
  testid: 'sequencer-search',
})

export const getSequencerFilterQuery = filter.getQuery
export const useSequencerFilterQuery = filter.useQuery
export const setSequencerFilterQuery = filter.setQuery

/** The empty strip above the left column: the filter field, and "Add sheet". */
export const SequencerFilterField: React.FC<{
  sheet: Sheet
  leftWidth: number
}> = ({sheet, leftWidth}) => (
  <div
    className={styles.leftFilter}
    style={{
      top: transportStripHeight,
      height: topStripHeight,
      width: leftWidth,
    }}
  >
    <filter.Field className={styles.leftFilterField} />
    <Tooltip content="Add another sheet’s sequence">
      <IconButton
        label="Add sheet"
        size="sm"
        className={styles.addSheet}
        data-testid="sequencer-add-sheet"
        onClick={() => addSheetClipRequest.set({sheet})}
      >
        <Plus />
      </IconButton>
    </Tooltip>
  </div>
)
