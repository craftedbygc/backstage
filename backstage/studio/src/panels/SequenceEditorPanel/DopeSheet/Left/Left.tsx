import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useMemo} from 'react'
import {LeftListContext} from './LeftListContext'
import type {LeftListRow} from './LeftListContext'
import {collectCollapsibles} from './collectCollapsibles'
import {setCollapsedSheetItems} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import SheetRow from './SheetRow'
import {useSequenceEditorPaneLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/SequenceEditorPaneLayoutContext'
import styles from './LeftRow.module.css'

const Left: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const {isDocked} = useSequenceEditorPaneLayout()
  const actions = useMemo(
    () => ({
      setAllCollapsed: (collapsed: boolean, row: LeftListRow) =>
        setCollapsedSheetItems(collapsed, collectCollapsibles(row)),
    }),
    [],
  )

  return usePrism(() => {
    const tree = val(layoutP.tree)
    const width = val(layoutP.leftDims.width)

    return (
      <div
        className={styles.column}
        data-docked={isDocked ? '' : undefined}
        style={{width: width + 'px', top: tree.top + 'px'}}
      >
        <LeftListContext.Provider value={actions}>
          <ul className={styles.list}>
            <SheetRow leaf={tree} layoutP={layoutP} />
          </ul>
        </LeftListContext.Provider>
      </div>
    )
  }, [layoutP, isDocked, actions])
}

export default Left
