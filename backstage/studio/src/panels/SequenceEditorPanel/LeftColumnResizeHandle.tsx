import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useMemo} from 'react'
import type {SequenceEditorPanelLayout} from './layout/layout'
import {clampSequenceLeftWidth} from './layout/layout'
import styles from './LeftColumnResizeHandle.module.css'

/** Drag the edge between the names column and the tracks to resize it. */
const LeftColumnResizeHandle: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  leftWidth: number
}> = ({layoutP, leftWidth}) => {
  const [ref, node] = useRefAndState<HTMLDivElement>(null as $IntentionalAny)

  const dragOpts: Parameters<typeof useDrag>[1] = useMemo(() => {
    return {
      debugName: 'SequenceEditorPanel/LeftColumnResizeHandle',
      lockCursorTo: 'ew-resize',
      onDragStart() {
        let tempTransaction: CommitOrDiscard | undefined
        const startWidth = val(layoutP.leftDims.width)
        const panelWidth = val(layoutP.panelDims.width)

        return {
          onDrag(dx) {
            const width = clampSequenceLeftWidth(startWidth + dx, panelWidth)
            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.panels.sequenceEditor.setLeftWidth({
                width,
              })
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) tempTransaction?.commit()
            else tempTransaction?.discard()
          },
        }
      },
    }
  }, [layoutP])

  const [isDragging] = useDrag(node, dragOpts)
  usePaneDragActive(isDragging)

  return (
    <div
      ref={ref}
      className={styles.handle}
      style={{left: leftWidth - 3}}
      data-dragging={isDragging || undefined}
    />
  )
}

export default LeftColumnResizeHandle
