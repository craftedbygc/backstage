import {
  getOutlineSelection,
  getSheetPropsObject,
} from '@unseenco/backstage/studio/selectors'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {createContext, useContext, useState} from 'react'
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
import SelectionDetails from './SelectionDetails'
import SheetDetails from './SheetDetails'
import ProjectDetails from './ProjectDetails'
import getStudio from '@unseenco/backstage/studio/getStudio'
import EmptyState from './EmptyState'
import DetailHead from './DetailHead'
import DetailsButtons from './detailsButtons/DetailsButtons'
import {sheetHasDetailsButtons} from './detailsButtons/detailsButtonsRegistry'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import styles from './DetailPanel.module.css'
import useLockSet from '@unseenco/backstage/studio/uiComponents/useLockSet'
import {usePresenceListenersOnRootElement} from '@unseenco/backstage/studio/uiComponents/usePresence'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizers from '@unseenco/backstage/studio/panels/BasePanel/PanelResizers'
import {detailPanelId} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'

const defaultDetailPanelWidth = studioTokenDefaults.detailsWidth
const defaultDetailPanelGutter = 10
// Clear of the toolbar's capsules, as the floating board places it.
const defaultDetailPanelTop = 10 + studioTokenDefaults.toolbarHeight + 10

const defaultDetailPanelHeight = 560

/** Top right, a fixed size (see `positionUnit` on `BasePanel`). */
export const defaultPosition: PanelPosition = {
  unit: 'px',
  autoHeight: true,
  edges: {
    left: {
      from: 'screenRight',
      distance: defaultDetailPanelGutter + defaultDetailPanelWidth,
    },
    right: {from: 'screenRight', distance: defaultDetailPanelGutter},
    top: {from: 'screenTop', distance: defaultDetailPanelTop},
    bottom: {
      from: 'screenTop',
      distance: defaultDetailPanelTop + defaultDetailPanelHeight,
    },
  },
}

export const minDims = {width: 280, height: 200}

export const contextMenuShownContext = createContext<
  ReturnType<typeof useLockSet>
>([false, () => () => {}])

const DetailPanelContent: React.FC<{}> = () => {
  const panel = usePanel()
  const {fillsSlot: isDocked, detailsWidth, viewportHeight} = useLayoutMode()
  const pin = useVal(getStudio().atomP.ahistoric.pinDetails) !== false

  const [isContextMenuShown] = useContext(contextMenuShownContext)

  const showDetailsPanel = isDocked ? pin : pin || isContextMenuShown

  const [containerElt, setContainerElt] = useState<null | HTMLElement>(null)
  usePresenceListenersOnRootElement(containerElt)

  // Docked, the slot around the pane holds the resize handle.
  const resizeHandles = isDocked ? null : <PanelResizers />

  const layer = useFloatingPaneLayer(
    floatingPaneBaseZIndex.propsPanel,
    !isDocked,
  )

  return usePrism(() => {
    const selection = getOutlineSelection()
    const objects = selection.filter(isSheetObject)
    const [obj] = objects
    const sheet = selection.find(isSheet)
    const project = selection.find(isProject)

    let testId: string | undefined
    let content: React.ReactNode
    if (objects.length > 1) {
      testId = 'DetailPanel-Selection'
      content = <SelectionDetails objects={objects} />
    } else if (obj && isSheetPropsObjectKey(obj.address.objectKey)) {
      testId = 'DetailPanel-Sheet'
      content = <SheetDetails sheetPropsObject={obj} />
    } else if (obj) {
      testId = 'DetailPanel-Object'
      content = <ObjectDetails obj={obj} />
    } else if (sheet && getSheetPropsObject(sheet)) {
      testId = 'DetailPanel-Sheet'
      content = <SheetDetails sheetPropsObject={getSheetPropsObject(sheet)!} />
    } else if (sheet && sheetHasDetailsButtons(sheet)) {
      testId = 'DetailPanel-Sheet'
      content = (
        <>
          <DetailHead path={[sheet.address.sheetId]} />
          <DetailsButtons sheet={sheet} />
        </>
      )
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
        data-tour="details"
        data-testid={testId}
        data-docked={isDocked ? '' : undefined}
        data-pane-card={isDocked ? undefined : ''}
        data-hidden={showDetailsPanel ? undefined : ''}
        ref={setContainerElt}
        style={{
          ...(isDocked
            ? {zIndex: panelZIndexes.propsPanel}
            : {
                zIndex: layer.zIndex,
                ...floatingCardStyle(panel),
              }),
        }}
        onPointerDownCapture={layer.onPointerDownCapture}
      >
        {resizeHandles}
        <ScrollArea grow viewportClassName={styles.body}>
          {content}
        </ScrollArea>
      </aside>
    )
  }, [
    showDetailsPanel,
    panel,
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
  const {fillsSlot: isDocked, detailsWidth, viewportHeight} = useLayoutMode()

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
        panelId={detailPanelId}
        defaultPosition={defaultPosition}
        minDims={minDims}
        overrideDims={overrideDims}
        positionUnit="px"
      >
        <DetailPanelContent />
      </BasePanel>
    </contextMenuShownContext.Provider>
  )
}
