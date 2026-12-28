import React from 'react'
import {createPaneFilter} from '@unseenco/backstage/studio/panels/paneFilter'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import styles from './SequenceEditorPanel.module.css'

const filter = createPaneFilter({
  label: 'Filter objects',
  testid: 'sequencer-search',
})

export const getSequencerFilterQuery = filter.getQuery
export const useSequencerFilterQuery = filter.useQuery
export const setSequencerFilterQuery = filter.setQuery

/** The filter field in the empty strip above the left column. */
export const SequencerFilterField: React.FC<{leftWidth: number}> = ({
  leftWidth,
}) => (
  <div
    className={styles.leftFilter}
    style={{
      top: transportStripHeight,
      height: topStripHeight,
      width: leftWidth,
    }}
  >
    <filter.Field className={styles.leftFilterField} />
  </div>
)
