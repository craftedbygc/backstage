import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import DopeSheetSelectionView from './DopeSheetSelectionView'
import HorizontallyScrollableArea from './HorizontallyScrollableArea'
import SheetRow from './SheetRow'
import styles from './Track.module.css'
import {
  SEQUENCE_EDITOR_BOTTOM_SCROLL_SLACK_PX,
  SEQUENCE_EDITOR_CONTENT_WIDTH,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/sequenceEditorLayoutConstants'

const Right: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  return usePrism(() => {
    const tree = val(layoutP.tree)
    const height =
      val(layoutP.tree.top) +
      // stretch the height of the dope sheet in case the rows don't cover its whole vertical space
      Math.max(
        val(layoutP.tree.heightIncludingChildren),
        val(layoutP.dopeSheetDims.height),
      ) +
      SEQUENCE_EDITOR_BOTTOM_SCROLL_SLACK_PX

    return (
      <>
        <HorizontallyScrollableArea layoutP={layoutP} height={height}>
          <DopeSheetSelectionView layoutP={layoutP} height={height}>
            <ul
              className={`${styles.list} ${styles.content}`}
              style={{
                top: tree.top + 'px',
                width: SEQUENCE_EDITOR_CONTENT_WIDTH + 'px',
              }}
            >
              <SheetRow leaf={tree} layoutP={layoutP} />
            </ul>
          </DopeSheetSelectionView>
        </HorizontallyScrollableArea>
      </>
    )
  }, [layoutP])
}

export default Right
