import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import SheetRow from './SheetRow'
import {useSequenceEditorPaneLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/SequenceEditorPaneLayoutContext'
import styles from './LeftRow.module.css'

const Left: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const {isDocked} = useSequenceEditorPaneLayout()

  return usePrism(() => {
    const tree = val(layoutP.tree)
    const width = val(layoutP.leftDims.width)

    return (
      <div
        className={styles.column}
        data-docked={isDocked ? '' : undefined}
        style={{width: width + 'px', top: tree.top + 'px'}}
      >
        <ul className={styles.list}>
          <SheetRow leaf={tree} layoutP={layoutP} />
        </ul>
      </div>
    )
  }, [layoutP, isDocked])
}

export default Left
