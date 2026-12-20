import React, {useEffect, useLayoutEffect, useState} from 'react'
import {
  floatingCardStyle,
  panelZIndexes,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import ProjectsList from './ProjectsList/ProjectsList'
import {OutlineSearchField} from './outlineSearch'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import useHotspot from '@unseenco/backstage/studio/uiComponents/useHotspot'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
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
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'
import styles from './OutlinePanel.module.css'

const defaultOutlineGutter = 10
// Under the toolbar's capsules, as the floating board places it.
const defaultOutlineTop = 10 + studioTokenDefaults.toolbarHeight + 10
const defaultOutlineHeight = 300

const windowWidth = () =>
  typeof window !== 'undefined' ? window.innerWidth : 1920
const windowHeight = () =>
  typeof window !== 'undefined' ? window.innerHeight : 1080

/** Where the floating outline sits until it's moved: the top left. */
const defaultPosition: PanelPosition = {
  edges: {
    left: {from: 'screenLeft', distance: defaultOutlineGutter / windowWidth()},
    right: {
      from: 'screenLeft',
      distance:
        (defaultOutlineGutter + studioTokenDefaults.outlineWidth) /
        windowWidth(),
    },
    top: {from: 'screenTop', distance: defaultOutlineTop / windowHeight()},
    bottom: {
      from: 'screenTop',
      distance: (defaultOutlineTop + defaultOutlineHeight) / windowHeight(),
    },
  },
}

const minDims = {width: 180, height: 100}

function unpinOutline() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinOutline(false)
  })
}

/**
 * The outline. Docked, it fills the outline pane; floating, it's a card
 * (under the toolbar until moved by its bar), shown while pinned or while the
 * pointer is at the left edge (the hotspot) or over it.
 */
const OutlinePanelContent: React.FC<{}> = () => {
  const pin = useVal(getStudio().atomP.ahistoric.pinOutline) ?? true
  const {isDocked} = useLayoutMode()
  const show = useVal(shouldShowOutlineD)
  const active = useHotspot('left', {disabled: isDocked})

  useLayoutEffect(() => {
    if (isDocked) return
    isOutlinePanelHotspotActiveB.set(active)
  }, [active, isDocked])

  // cleanup
  useEffect(() => {
    return () => {
      isOutlinePanelHoveredB.set(false)
      isOutlinePanelHotspotActiveB.set(false)
    }
  }, [])

  const visible = isDocked ? pin : pin || show
  const {dims} = usePanel()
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
      data-docked={isDocked ? '' : undefined}
      data-hidden={visible ? undefined : ''}
      style={
        isDocked
          ? {zIndex: panelZIndexes.outlinePanel}
          : {zIndex: layer.zIndex, ...floatingCardStyle(dims)}
      }
      onPointerDownCapture={layer.onPointerDownCapture}
      onMouseEnter={() => {
        if (!isDocked) isOutlinePanelHoveredB.set(true)
      }}
      onMouseLeave={() => {
        if (!isDocked) isOutlinePanelHoveredB.set(false)
      }}
    >
      {!isDocked && (
        <div
          className={cx(styles.bar, dragZoneClassName)}
          data-dragging={isDragging || undefined}
          ref={setBarNode}
        >
          <PaneGrip />
          <b>Outline</b>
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
      <div className={styles.scroll}>
        <ul className={styles.tree}>
          <ProjectsList />
        </ul>
      </div>
    </aside>
  )
}

const OutlinePanel: React.FC<{}> = () => {
  const {isDocked} = useLayoutMode()
  return (
    <BasePanel
      panelId={'outlinePanel' as UIPanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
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

const isOutlinePanelHotspotActiveB = new Atom<boolean>(false)
const isOutlinePanelHoveredB = new Atom<boolean>(false)

export const shouldShowOutlineD = prism<boolean>(() => {
  const isHovered = val(isOutlinePanelHoveredB.prism)
  const isHotspotActive = val(isOutlinePanelHotspotActiveB.prism)

  return isHovered || isHotspotActive
})
