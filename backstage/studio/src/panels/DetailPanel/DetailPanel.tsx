import {
  getOutlineSelection,
  getSheetPropsObject,
} from '@unseenco/backstage/studio/selectors'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react'
import {
  isProject,
  isSheet,
  isSheetObject,
} from '@unseenco/backstage-shared/instanceTypes'
import {
  floatingCardStyle,
  panelZIndexes,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import ObjectDetails from './ObjectDetails'
import SheetDetails from './SheetDetails'
import ProjectDetails from './ProjectDetails'
import getStudio from '@unseenco/backstage/studio/getStudio'
import useHotspot from '@unseenco/backstage/studio/uiComponents/useHotspot'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import EmptyState from './EmptyState'
import DetailHead from './DetailHead'
import styles from './DetailPanel.module.css'
import useLockSet from '@unseenco/backstage/studio/uiComponents/useLockSet'
import {usePresenceListenersOnRootElement} from '@unseenco/backstage/studio/uiComponents/usePresence'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizeHandle from '@unseenco/backstage/studio/panels/BasePanel/PanelResizeHandle'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'

const defaultDetailPanelWidth = studioTokenDefaults.detailsWidth
const defaultDetailPanelGutter = 10
// Under the toolbar's capsules, as the floating board places it.
const defaultDetailPanelTop = 10 + studioTokenDefaults.toolbarHeight + 10

export const defaultPosition: PanelPosition = {
  edges: {
    left: {
      from: 'screenRight',
      distance:
        (defaultDetailPanelGutter + defaultDetailPanelWidth) /
        (typeof window !== 'undefined' ? window.innerWidth : 1920),
    },
    right: {
      from: 'screenRight',
      distance:
        defaultDetailPanelGutter /
        (typeof window !== 'undefined' ? window.innerWidth : 1920),
    },
    top: {
      from: 'screenTop',
      distance:
        defaultDetailPanelTop /
        (typeof window !== 'undefined' ? window.innerHeight : 1080),
    },
    bottom: {
      from: 'screenTop',
      distance:
        (defaultDetailPanelTop + 350) /
        (typeof window !== 'undefined' ? window.innerHeight : 1080),
    },
  },
}

export const minDims = {width: 280, height: 200}

export const contextMenuShownContext = createContext<
  ReturnType<typeof useLockSet>
>([false, () => () => {}])

const DetailPanelContent: React.FC<{}> = () => {
  const {dims} = usePanel()
  const {isDocked, detailsWidth, viewportHeight} = useLayoutMode()
  const pin = useVal(getStudio().atomP.ahistoric.pinDetails) !== false

  const hotspotActive = useHotspot('right', {disabled: isDocked})

  useLayoutEffect(() => {
    if (isDocked) return
    isDetailPanelHotspotActiveB.set(hotspotActive)
  }, [hotspotActive, isDocked])

  // cleanup
  useEffect(() => {
    return () => {
      isDetailPanelHoveredB.set(false)
      isDetailPanelHotspotActiveB.set(false)
    }
  }, [])

  const [isContextMenuShown] = useContext(contextMenuShownContext)

  const showDetailsPanel = isDocked
    ? pin
    : pin || hotspotActive || isContextMenuShown

  const [containerElt, setContainerElt] = useState<null | HTMLElement>(null)
  usePresenceListenersOnRootElement(containerElt)

  const panelWidth = isDocked ? detailsWidth : dims.width

  // Docked, the slot around the pane holds the resize handle.
  const resizeHandle = isDocked ? null : <PanelResizeHandle which="Left" />

  const layer = useFloatingPaneLayer(
    floatingPaneBaseZIndex.propsPanel,
    !isDocked,
  )

  return usePrism(() => {
    const selection = getOutlineSelection()
    const obj = selection.find(isSheetObject)
    const sheet = selection.find(isSheet)
    const project = selection.find(isProject)

    let testId: string | undefined
    let content: React.ReactNode
    if (obj && isSheetPropsObjectKey(obj.address.objectKey)) {
      testId = 'DetailPanel-Sheet'
      content = <SheetDetails sheetPropsObject={obj} />
    } else if (obj) {
      testId = 'DetailPanel-Object'
      content = <ObjectDetails objects={[obj]} />
    } else if (sheet && getSheetPropsObject(sheet)) {
      testId = 'DetailPanel-Sheet'
      content = <SheetDetails sheetPropsObject={getSheetPropsObject(sheet)!} />
    } else if (project) {
      content = (
        <>
          <DetailHead path={[project.address.projectId]} />
          <ProjectDetails projects={[project]} />
        </>
      )
    } else {
      content = (
        <>
          {/* Floating, the card keeps its title bar (and grip) when empty. */}
          {!isDocked && <DetailHead path={['Details']} />}
          <EmptyState />
        </>
      )
    }

    return (
      <aside
        className={styles.panel}
        aria-label="Details"
        data-testid={testId}
        data-docked={isDocked ? '' : undefined}
        data-hidden={showDetailsPanel ? undefined : ''}
        ref={setContainerElt}
        style={{
          ...(isDocked
            ? {zIndex: panelZIndexes.propsPanel}
            : {
                zIndex: layer.zIndex,
                width: panelWidth,
                ...floatingCardStyle(dims),
              }),
        }}
        onPointerDownCapture={layer.onPointerDownCapture}
        onMouseEnter={() => {
          if (!isDocked) isDetailPanelHoveredB.set(true)
        }}
        onMouseLeave={() => {
          if (!isDocked) isDetailPanelHoveredB.set(false)
        }}
      >
        {resizeHandle}
        <div className={styles.body}>{content}</div>
      </aside>
    )
  }, [
    showDetailsPanel,
    dims,
    isDocked,
    detailsWidth,
    viewportHeight,
    containerElt,
    layer.zIndex,
    layer.onPointerDownCapture,
  ])
}

export default () => {
  const lockSet = useLockSet()
  const {isDocked, detailsWidth, viewportHeight} = useLayoutMode()

  const overrideDims = isDocked
    ? {
        width: detailsWidth,
        height: viewportHeight,
        left: 0,
        top: 0,
      }
    : undefined

  return (
    <contextMenuShownContext.Provider value={lockSet}>
      <BasePanel
        panelId={'detailPanel' as UIPanelId}
        defaultPosition={defaultPosition}
        minDims={minDims}
        overrideDims={overrideDims}
      >
        <DetailPanelContent />
      </BasePanel>
    </contextMenuShownContext.Provider>
  )
}

const isDetailPanelHotspotActiveB = new Atom<boolean>(false)
const isDetailPanelHoveredB = new Atom<boolean>(false)

export const shouldShowDetailD = prism<boolean>(() => {
  const isHovered = val(isDetailPanelHoveredB.prism)
  const isHotspotActive = val(isDetailPanelHotspotActiveB.prism)

  return isHovered || isHotspotActive
})
