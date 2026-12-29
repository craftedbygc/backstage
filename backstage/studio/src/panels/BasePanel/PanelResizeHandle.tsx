import {
  getStudioRect,
  studioWindowSize,
} from '@unseenco/backstage/studio/styles/studioScale'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import React, {useMemo, useRef} from 'react'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import styles from './BasePanel.module.css'
import {panelDimsToPanelPosition, usePanel} from './BasePanel'
import {clamp} from 'lodash-es'
import {minVisibleSize} from './common'

type Which =
  | 'Top'
  | 'Bottom'
  | 'Left'
  | 'Right'
  | 'TopLeft'
  | 'TopRight'
  | 'BottomLeft'
  | 'BottomRight'

const cursors: {[which in Which]: string} = {
  Top: 'ns-resize',
  Bottom: 'ns-resize',
  Left: 'ew-resize',
  Right: 'ew-resize',
  TopLeft: 'nw-resize',
  TopRight: 'ne-resize',
  BottomLeft: 'sw-resize',
  BottomRight: 'se-resize',
}

const PanelResizeHandle: React.FC<{
  which: Which
}> = ({which}) => {
  const panelStuff = usePanel()
  const panelStuffRef = useRef(panelStuff)
  panelStuffRef.current = panelStuff

  const [ref, node] = useRefAndState<HTMLDivElement>(null as $IntentionalAny)
  const dragOpts: Parameters<typeof useDrag>[1] = useMemo(() => {
    return {
      debugName: 'PanelResizeHandle',
      lockCursorTo: cursors[which],
      onDragStart() {
        let tempTransaction: CommitOrDiscard | undefined

        const stuffBeforeDrag = panelStuffRef.current
        // A content-sized pane starts from the height it's drawn at.
        const pane = node?.parentElement
        const drawnHeight = pane ? getStudioRect(pane).height : undefined
        const dimsBeforeDrag = {
          ...stuffBeforeDrag.dims,
          ...(stuffBeforeDrag.autoHeight && drawnHeight
            ? {height: drawnHeight}
            : {}),
        }
        const resizesHeight = which !== 'Left' && which !== 'Right'
        const unlock = panelStuff.addBoundsHighlightLock()

        return {
          onDrag(dx, dy) {
            const newDims: (typeof panelStuff)['dims'] = {...dimsBeforeDrag}

            if (which.startsWith('Bottom')) {
              newDims.height = Math.max(
                newDims.height + dy,
                stuffBeforeDrag.minDims.height,
              )
            } else if (which.startsWith('Top')) {
              const bottom = newDims.top + newDims.height
              const top = clamp(
                newDims.top + dy,
                0,
                Math.min(
                  bottom - stuffBeforeDrag.minDims.height,
                  studioWindowSize().height - minVisibleSize,
                ),
              )
              const height = bottom - top

              newDims.height = height
              newDims.top = top
            }
            if (which.endsWith('Left')) {
              const right = newDims.left + newDims.width
              const left = Math.min(
                newDims.left + dx,
                Math.min(
                  right - stuffBeforeDrag.minDims.width,
                  studioWindowSize().width - minVisibleSize,
                ),
              )
              const width = right - left

              newDims.width = width
              newDims.left = left
            } else if (which.endsWith('Right')) {
              newDims.width = Math.max(
                Math.min(newDims.width + dx, stuffBeforeDrag.maxWidth),
                Math.max(
                  stuffBeforeDrag.minDims.width,
                  minVisibleSize - dimsBeforeDrag.left,
                ),
              )
            }

            const position = panelDimsToPanelPosition(
              newDims,
              studioWindowSize(),
              stuffBeforeDrag.positionUnit,
              // Resizing the height fixes it; until then it follows content.
              stuffBeforeDrag.autoHeight && !(resizesHeight && dy !== 0),
            )

            tempTransaction?.discard()
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.studio.historic.panelPositions.setPanelPosition({
                position,
                panelId: stuffBeforeDrag.positionId,
              })
            })
          },
          onDragEnd(dragHappened) {
            unlock()
            if (dragHappened) {
              tempTransaction?.commit()
            } else {
              tempTransaction?.discard()
            }
          },
        }
      },
    }
  }, [which, node])

  const [isDragging] = useDrag(node, dragOpts)
  usePaneDragActive(isDragging)
  const isOnCorner = which.length > 6

  return (
    <div
      ref={ref}
      className={cx(
        styles.resize,
        isOnCorner && styles.corner,
        styles[which.charAt(0).toLowerCase() + which.slice(1)],
      )}
      data-dragging={isDragging || undefined}
      data-highlighted={
        (panelStuff.boundsHighlighted && isOnCorner) || undefined
      }
      style={{cursor: cursors[which]}}
    />
  )
}

export default PanelResizeHandle
