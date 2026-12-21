import {useVal} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import Left from './Left/Left'
import DopeSheetBackground from './Right/DopeSheetBackground'
import Right from './Right/Right'
import VerticalScrollContainer from '@unseenco/backstage/studio/panels/SequenceEditorPanel/VerticalScrollContainer'
import {SequenceEditorPaneLayoutProvider} from './SequenceEditorPaneLayoutContext'
import {useSequencerFilterQuery} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequencerFilter'
import styles from './DopeSheet.module.css'

const DopeSheet: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  isDocked: boolean
}> = ({layoutP, isDocked}) => {
  const height = useVal(layoutP.dopeSheetDims.height)
  const leftWidth = useVal(layoutP.leftDims.width)
  const isEmpty = useVal(layoutP.tree.children).length === 0
  const filtering = useSequencerFilterQuery() !== ''

  return (
    <div className={styles.dopeSheet} style={{height}}>
      <DopeSheetBackground layoutP={layoutP} />
      {isEmpty && (
        <div className={styles.empty} style={{width: leftWidth}}>
          {filtering ? (
            <strong>No matching objects</strong>
          ) : (
            <>
              <strong>Nothing sequenced yet</strong>
              <span>
                Select an object and click a property's keyframe dot to sequence
                it. Its rows and keyframes will appear here.
              </span>
            </>
          )}
        </div>
      )}
      <SequenceEditorPaneLayoutProvider isDocked={isDocked}>
        <VerticalScrollContainer viewportHeight={height}>
          <Left layoutP={layoutP} />
          <Right layoutP={layoutP} />
        </VerticalScrollContainer>
      </SequenceEditorPaneLayoutProvider>
    </div>
  )
}

export default DopeSheet
