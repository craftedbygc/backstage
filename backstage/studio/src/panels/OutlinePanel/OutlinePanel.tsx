import React, {useEffect, useLayoutEffect} from 'react'
import {panelZIndexes} from '@unseenco/backstage/studio/panels/BasePanel/common'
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
import styles from './OutlinePanel.module.css'

function unpinOutline() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinOutline(false)
  })
}

/**
 * The outline. Docked, it fills the outline pane; floating, it's a card
 * under the toolbar, shown while pinned or while the pointer is at the
 * left edge (the hotspot) or over it.
 */
const OutlinePanel: React.FC<{}> = () => {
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

  return (
    <aside
      className={styles.panel}
      aria-label="Outline"
      data-docked={isDocked ? '' : undefined}
      data-hidden={visible ? undefined : ''}
      style={{zIndex: panelZIndexes.outlinePanel}}
      onMouseEnter={() => {
        if (!isDocked) isOutlinePanelHoveredB.set(true)
      }}
      onMouseLeave={() => {
        if (!isDocked) isOutlinePanelHoveredB.set(false)
      }}
    >
      {!isDocked && (
        <div className={styles.bar}>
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

export default OutlinePanel

const isOutlinePanelHotspotActiveB = new Atom<boolean>(false)
const isOutlinePanelHoveredB = new Atom<boolean>(false)

export const shouldShowOutlineD = prism<boolean>(() => {
  const isHovered = val(isOutlinePanelHoveredB.prism)
  const isHotspotActive = val(isOutlinePanelHotspotActiveB.prism)

  return isHovered || isHotspotActive
})
