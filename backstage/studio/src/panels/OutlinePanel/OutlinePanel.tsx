import React, {useState} from 'react'
import {
  floatingCardStyle,
  panelZIndexes,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import ProjectsList from './ProjectsList/ProjectsList'
import {OutlineSearchField} from './outlineSearch'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {Close} from '@unseenco/backstage/studio/uiComponents/icons'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import {
  PaneGrip,
  dragZoneClassName,
  usePaneDrag,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import {outlinePanelId} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import CombinePanesButton from '@unseenco/backstage/studio/panels/BasePanel/CombinePanesButton'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'
import PanelResizers from '@unseenco/backstage/studio/panels/BasePanel/PanelResizers'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import styles from './OutlinePanel.module.css'

const defaultOutlineGutter = 10
// Clear of the toolbar's capsules, as the floating board places it.
const defaultOutlineTop = 10 + studioTokenDefaults.toolbarHeight + 10
const defaultOutlineHeight = 300

/**
 * Where the floating outline sits until it's moved: the top left, a fixed
 * size (see `positionUnit` on `BasePanel`).
 */
export const defaultPosition: PanelPosition = {
  unit: 'px',
  autoHeight: true,
  edges: {
    left: {from: 'screenLeft', distance: defaultOutlineGutter},
    right: {
      from: 'screenLeft',
      distance: defaultOutlineGutter + studioTokenDefaults.outlineWidth,
    },
    top: {from: 'screenTop', distance: defaultOutlineTop},
    bottom: {
      from: 'screenTop',
      distance: defaultOutlineTop + defaultOutlineHeight,
    },
  },
}

export const minDims = {width: 180, height: 100}

function unpinOutline() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinOutline(false)
  })
}

/**
 * The outline. Docked, it fills the outline pane; floating, it's a card
 * (above the toolbar), shown while pinned.
 */
const OutlinePanelContent: React.FC<{}> = () => {
  const pin = useVal(getStudio().atomP.ahistoric.pinOutline) ?? true
  const {fillsSlot: isDocked} = useLayoutMode()
  const visible = pin
  const panel = usePanel()
  const [barNode, setBarNode] = useState<HTMLDivElement | null>(null)
  const isDragging = usePaneDrag(barNode, !isDocked)
  const layer = useFloatingPaneLayer(
    floatingPaneBaseZIndex.outlinePanel,
    !isDocked,
  )

  return (
    <aside
      className={styles.panel}
      aria-label="Outline"
      data-tour="outline"
      data-docked={isDocked ? '' : undefined}
      data-pane-card={isDocked ? undefined : ''}
      data-hidden={visible ? undefined : ''}
      style={
        isDocked
          ? {zIndex: panelZIndexes.outlinePanel}
          : {zIndex: layer.zIndex, ...floatingCardStyle(panel)}
      }
      onPointerDownCapture={layer.onPointerDownCapture}
    >
      {!isDocked && <PanelResizers />}
      {!isDocked && (
        <div
          className={cx(styles.bar, dragZoneClassName)}
          data-dragging={isDragging || undefined}
          ref={setBarNode}
        >
          <PaneGrip />
          <b>Outline</b>
          <CombinePanesButton />
          {pin && (
            <Tooltip content="Close outline">
              <IconButton
                label="Close outline"
                size="sm"
                onClick={unpinOutline}
              >
                <Close />
              </IconButton>
            </Tooltip>
          )}
        </div>
      )}
      <OutlineSearchField />
      {isDocked && (
        <div className={styles.sect}>
          <span>Outline</span>
        </div>
      )}
      <ScrollArea grow viewportClassName={styles.scroll}>
        <ul className={styles.tree}>
          <ProjectsList />
        </ul>
      </ScrollArea>
    </aside>
  )
}

const OutlinePanel: React.FC<{}> = () => {
  const {fillsSlot: isDocked} = useLayoutMode()
  return (
    <BasePanel
      panelId={outlinePanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
      positionUnit="px"
      // Docked, the outline pane's slot places it.
      overrideDims={
        isDocked ? {left: 0, top: 0, width: 0, height: 0} : undefined
      }
    >
      <OutlinePanelContent />
    </BasePanel>
  )
}

export default OutlinePanel
