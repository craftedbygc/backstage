import type {Pointer} from '@unseenco/backstage/dataverse'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_Row} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React from 'react'
import {
  SequencerTrackEmphasisProvider,
  useSequencerTrackEmphasis,
} from './sequencerTrackEmphasis'
import styles from './Track.module.css'

const RightRowTrackVisuals: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const emphasis = useSequencerTrackEmphasis()
  return (
    <div className={styles.visuals} data-emphasis={emphasis}>
      {children}
    </div>
  )
}

const RightRow: React.FC<{
  leaf: SequenceEditorTree_Row<string>
  layoutP: Pointer<SequenceEditorPanelLayout>
  node: React.ReactElement
  isCollapsed: boolean
  children?: React.ReactNode | undefined
}> = ({leaf, layoutP, children, node, isCollapsed}) => {
  const hasChildren = Array.isArray(children) && children.length > 0

  return leaf.shouldRender ? (
    <SequencerTrackEmphasisProvider leaf={leaf} layoutP={layoutP}>
      <li className={styles.row}>
        <div className={styles.node} style={{height: leaf.nodeHeight + 'px'}}>
          <RightRowTrackVisuals>{node}</RightRowTrackVisuals>
        </div>
        {hasChildren && <ul className={styles.list}>{children}</ul>}
      </li>
    </SequencerTrackEmphasisProvider>
  ) : null
}

export default RightRow
