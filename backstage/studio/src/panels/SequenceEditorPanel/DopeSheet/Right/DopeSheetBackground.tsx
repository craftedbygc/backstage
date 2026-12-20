import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {useVal} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import styles from './Track.module.css'
import FrameGrid from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameGrid/FrameGrid'

const DopeSheetBackground: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const width = useVal(layoutP.rightDims.width)
  const leftWidth = useVal(layoutP.leftDims.width)
  const height = useVal(layoutP.panelDims.height)

  return (
    <div
      className={styles.background}
      style={{left: leftWidth + 'px', zIndex: zIndexes.rightBackground}}
    >
      <FrameGrid width={width} height={height} layoutP={layoutP} />
    </div>
  )
}

export default DopeSheetBackground
