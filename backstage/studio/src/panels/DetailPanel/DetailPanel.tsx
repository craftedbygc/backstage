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
import styled, {css} from 'styled-components'
import {
  isProject,
  isSheet,
  isSheetObject,
} from '@unseenco/backstage-shared/instanceTypes'
import {
  panelZIndexes,
  TitleBar_Piece,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import ObjectDetails from './ObjectDetails'
import SheetDetails from './SheetDetails'
import ProjectDetails from './ProjectDetails'
import getStudio from '@unseenco/backstage/studio/getStudio'
import useHotspot from '@unseenco/backstage/studio/uiComponents/useHotspot'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import EmptyState from './EmptyState'
import useLockSet from '@unseenco/backstage/studio/uiComponents/useLockSet'
import {usePresenceListenersOnRootElement} from '@unseenco/backstage/studio/uiComponents/usePresence'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizeHandle from '@unseenco/backstage/studio/panels/BasePanel/PanelResizeHandle'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import DockResizeHandle from '@unseenco/backstage/studio/UIRoot/DockResizeHandle'

const headerHeight = `32px`

const defaultDetailPanelWidth = 350
const defaultDetailPanelGutter = 8
const defaultDetailPanelTop = 50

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

const Container = styled.div<{pin: boolean; $docked: boolean}>`
  ${pointerEventsAutoInNormalMode};
  background-color: ${({$docked}) =>
    $docked ? 'transparent' : 'var(--studio-panel-bg, #282b2f)'};
  position: ${({$docked}) => ($docked ? 'relative' : 'absolute')};
  height: ${({$docked}) => ($docked ? '100%' : 'fit-content')};
  z-index: ${panelZIndexes.propsPanel};

  border: ${({$docked}) =>
    $docked ? 'none' : '1px solid var(--studio-border)'};
  border-radius: ${({$docked}) =>
    $docked ? '0' : 'var(--studio-legacy-radius)'};
  box-sizing: border-box;

  display: ${({pin}) => (pin ? 'block' : 'none')};

  ${({$docked}) =>
    !$docked &&
    css`
      &:hover {
        display: block;
      }
    `};

  ${({$docked, pin}) =>
    $docked &&
    !pin &&
    css`
      display: none !important;
    `};
`

const Title = styled.div`
  margin: 0 10px;
  color: #919191;
  font-weight: 500;
  font-size: 10px;
  user-select: none;
  ${pointerEventsAutoInNormalMode};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`

const Header = styled.div`
  height: ${headerHeight};
  display: flex;
  align-items: center;
`

const Body = styled.div<{$docked: boolean; $noHeader?: boolean}>`
  ${pointerEventsAutoInNormalMode};
  max-height: ${({$docked}) => ($docked ? 'none' : 'calc(100vh - 100px)')};
  height: ${({$docked, $noHeader}) =>
    $docked ? ($noHeader ? '100%' : 'calc(100% - 32px)') : 'auto'};
  overflow-y: scroll;
  &::-webkit-scrollbar {
    display: none;
  }

  scrollbar-width: none;
  padding: 6px 2px 10px 0;
  display: flex;
  flex-direction: column;
  gap: var(--studio-legacy-row-gap, 3px);
  user-select: none;
  font-family: var(--studio-font-ui);
  font-size: 13px;
`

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

  const [containerElt, setContainerElt] = useState<null | HTMLDivElement>(null)
  usePresenceListenersOnRootElement(containerElt)

  const panelWidth = isDocked ? detailsWidth : dims.width
  const containerStyle = isDocked
    ? {width: '100%', height: '100%'}
    : {
        right: '12px',
        top: '52px',
        width: panelWidth + 'px',
      }

  const resizeHandle = isDocked ? (
    <DockResizeHandle edge="detailsLeft" />
  ) : (
    <PanelResizeHandle which="Left" />
  )

  return usePrism(() => {
    const selection = getOutlineSelection()
    const obj = selection.find(isSheetObject)
    const sheet = selection.find(isSheet)

    if (obj) {
      if (isSheetPropsObjectKey(obj.address.objectKey)) {
        return (
          <Container
            data-testid="DetailPanel-Sheet"
            pin={showDetailsPanel}
            $docked={isDocked}
            ref={setContainerElt}
            style={containerStyle}
            onMouseEnter={() => {
              if (!isDocked) isDetailPanelHoveredB.set(true)
            }}
            onMouseLeave={() => {
              if (!isDocked) isDetailPanelHoveredB.set(false)
            }}
          >
            {resizeHandle}
            <Body $docked={isDocked} $noHeader>
              <SheetDetails sheetPropsObject={obj} />
            </Body>
          </Container>
        )
      }

      return (
        <Container
          data-testid="DetailPanel-Object"
          pin={showDetailsPanel}
          $docked={isDocked}
          ref={setContainerElt}
          style={containerStyle}
          onMouseEnter={() => {
            if (!isDocked) isDetailPanelHoveredB.set(true)
          }}
          onMouseLeave={() => {
            if (!isDocked) isDetailPanelHoveredB.set(false)
          }}
        >
          {resizeHandle}
          <Body $docked={isDocked} $noHeader>
            <ObjectDetails objects={[obj]} />
          </Body>
        </Container>
      )
    }

    if (sheet) {
      const sheetProps = getSheetPropsObject(sheet)
      if (sheetProps) {
        return (
          <Container
            data-testid="DetailPanel-Sheet"
            pin={showDetailsPanel}
            $docked={isDocked}
            ref={setContainerElt}
            style={containerStyle}
            onMouseEnter={() => {
              if (!isDocked) isDetailPanelHoveredB.set(true)
            }}
            onMouseLeave={() => {
              if (!isDocked) isDetailPanelHoveredB.set(false)
            }}
          >
            {resizeHandle}
            <Body $docked={isDocked} $noHeader>
              <SheetDetails sheetPropsObject={sheetProps} />
            </Body>
          </Container>
        )
      }
    }
    const project = selection.find(isProject)
    if (project) {
      return (
        <Container
          pin={showDetailsPanel}
          $docked={isDocked}
          style={containerStyle}
        >
          {resizeHandle}
          <Header>
            <Title title={`${project.address.projectId}`}>
              <TitleBar_Piece>{project.address.projectId} </TitleBar_Piece>
            </Title>
          </Header>
          <Body $docked={isDocked}>
            <ProjectDetails projects={[project]} />
          </Body>
        </Container>
      )
    }

    return (
      <Container
        pin={showDetailsPanel}
        $docked={isDocked}
        style={containerStyle}
        onMouseEnter={() => {
          if (!isDocked) isDetailPanelHoveredB.set(true)
        }}
        onMouseLeave={() => {
          if (!isDocked) isDetailPanelHoveredB.set(false)
        }}
      >
        {resizeHandle}
        <EmptyState />
      </Container>
    )
  }, [
    showDetailsPanel,
    dims,
    isDocked,
    detailsWidth,
    viewportHeight,
    containerElt,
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
