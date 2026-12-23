import getStudio from '@unseenco/backstage/studio/getStudio'
import type {DockedLayoutSizes} from '@unseenco/backstage/studio/store/types/historic'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {clamp} from 'lodash-es'
import React, {useMemo} from 'react'
import styles from './DockResizeHandle.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {
  MAX_DOCKED_DETAILS_WIDTH,
  MAX_DOCKED_OUTLINE_WIDTH,
  MAX_DOCKED_PANES_WIDTH,
  MAX_DOCKED_SEQUENCER_HEIGHT,
  MIN_DOCKED_DETAILS_WIDTH,
  MIN_DOCKED_OUTLINE_WIDTH,
  MIN_DOCKED_PANES_WIDTH,
  MIN_DOCKED_SEQUENCER_HEIGHT,
} from './dockedLayoutConstants'
import {useLayoutMode} from './LayoutModeContext'

type DockResizeEdge =
  'outlineRight' | 'panesLeft' | 'detailsLeft' | 'sequencerTop'

const edgeConfig: {
  [edge in DockResizeEdge]: {
    key: keyof DockedLayoutSizes
    min: number
    max: number
    getDelta: (dx: number, dy: number) => number
  }
} = {
  outlineRight: {
    key: 'outlineWidth',
    min: MIN_DOCKED_OUTLINE_WIDTH,
    max: MAX_DOCKED_OUTLINE_WIDTH,
    getDelta: (dx) => dx,
  },
  panesLeft: {
    key: 'panesWidth',
    min: MIN_DOCKED_PANES_WIDTH,
    max: MAX_DOCKED_PANES_WIDTH,
    getDelta: (dx) => -dx,
  },
  detailsLeft: {
    key: 'detailsWidth',
    min: MIN_DOCKED_DETAILS_WIDTH,
    max: MAX_DOCKED_DETAILS_WIDTH,
    getDelta: (dx) => -dx,
  },
  sequencerTop: {
    key: 'sequencerHeight',
    min: MIN_DOCKED_SEQUENCER_HEIGHT,
    max: MAX_DOCKED_SEQUENCER_HEIGHT,
    getDelta: (_dx, dy) => -dy,
  },
}

const DockResizeHandle: React.FC<{edge: DockResizeEdge}> = ({edge}) => {
  const layout = useLayoutMode()
  const config = edgeConfig[edge]
  const size = layout[config.key]
  // The panes' column also leaves the page some room.
  const max =
    edge === 'panesLeft'
      ? Math.min(config.max, layout.maxPanesWidth)
      : config.max
  const [ref, node] = useRefAndState<HTMLDivElement>(null as $IntentionalAny)

  const dragOpts: Parameters<typeof useDrag>[1] = useMemo(() => {
    return {
      debugName: `DockResizeHandle-${edge}`,
      lockCursorTo: edge === 'sequencerTop' ? 'ns-resize' : 'ew-resize',
      onDragStart() {
        let tempTransaction: CommitOrDiscard | undefined
        const startValue = size

        return {
          onDrag(dx, dy) {
            const newValue = clamp(
              startValue + config.getDelta(dx, dy),
              config.min,
              max,
            )

            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.dockedLayout.setSize({
                key: config.key,
                value: newValue,
              })
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) {
              tempTransaction?.commit()
            } else {
              tempTransaction?.discard()
            }
          },
        }
      },
    }
  }, [edge, config, size, max])

  const [isDragging] = useDrag(node, dragOpts)
  usePaneDragActive(isDragging)

  return (
    <div
      ref={ref}
      className={cx(
        styles.handle,
        edge !== 'sequencerTop' && styles.vertical,
        styles[edge],
      )}
      data-dragging={isDragging || undefined}
    />
  )
}

export default DockResizeHandle
