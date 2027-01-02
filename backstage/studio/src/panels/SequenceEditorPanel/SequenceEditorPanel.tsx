import {
  getStudioRect,
  studioWindowSize,
  useStudioScale,
} from '@unseenco/backstage/studio/styles/studioScale'
import {resolveSequenceEditorSheet} from '@unseenco/backstage/studio/selectors'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {valToAtom} from '@unseenco/backstage-shared/utils/valToAtom'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism} from '@unseenco/backstage/dataverse'
import React, {useCallback, useLayoutEffect, useMemo, useState} from 'react'

import DopeSheet from './DopeSheet/DopeSheet'
import styles from './SequenceEditorPanel.module.css'
import GraphEditor from './GraphEditor/GraphEditor'
import type {PanelDims, SequenceEditorPanelLayout} from './layout/layout'
import {sequenceEditorPanelLayout} from './layout/layout'
import RightOverlay from './RightOverlay/RightOverlay'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import PanelWrapper from '@unseenco/backstage/studio/panels/BasePanel/PanelWrapper'
import FrameStampPositionProvider from './FrameStampPositionProvider'
import {sequencerPanelId} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import {usePresenceListenersOnRootElement} from '@unseenco/backstage/studio/uiComponents/usePresence'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import LeftColumnResizeHandle from './LeftColumnResizeHandle'
import {SequencerFilterField} from './sequencerFilter'
import PlaybackControls from './PlaybackControls/PlaybackControls'
import OpenClipPlayheadSync from '@unseenco/backstage/studio/sequenceClips/OpenClipPlayheadSync'
import GsapClipPlayheadSync from '@unseenco/backstage/studio/gsap/GsapClipPlayheadSync'
import GsapScrollTriggerLayoutSync from '@unseenco/backstage/studio/gsap/GsapScrollTriggerLayoutSync'

export const zIndexes = (() => {
  const s = {
    rightBackground: 0,
    scrollableArea: 0,
    rightOverlay: 0,
    lengthIndicatorCover: 0,
    lengthIndicatorStrip: 0,
    playhead: 0,
    currentFrameStamp: 0,
    marker: 0,
    horizontalScrollbar: 0,
  }

  // sort the z-indexes
  let i = -1
  for (const key of Object.keys(s)) {
    s[key] = i
    i++
  }

  return s
})()

export const defaultPosition: PanelPosition = {
  edges: {
    left: {from: 'screenLeft', distance: 0.1},
    right: {from: 'screenRight', distance: 0.2},
    top: {from: 'screenBottom', distance: 0.4},
    bottom: {from: 'screenBottom', distance: 0.01},
  },
}

export const minDims = {width: 800, height: 200}

const SequenceEditorPanel: React.FC<{}> = (props) => {
  const {isDocked, slotDims, sequencerHeight, viewportWidth} = useLayoutMode()

  const overrideDims = isDocked
    ? {
        width:
          typeof window !== 'undefined'
            ? studioWindowSize().width
            : viewportWidth,
        height: sequencerHeight,
        left: 0,
        top: 0,
      }
    : slotDims

  return (
    <BasePanel
      panelId={sequencerPanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
      overrideDims={overrideDims}
    >
      <Content />
    </BasePanel>
  )
}

const Content: React.FC<{}> = () => {
  const {dims} = usePanel()
  const {isDocked, fillsSlot, sequencerHeight} = useLayoutMode()
  const scale = useStudioScale()
  const [containerNode, setContainerNode] = useState<null | HTMLDivElement>(
    null,
  )
  const [dockedMeasuredWidth, setDockedMeasuredWidth] = useState<number | null>(
    null,
  )

  useLayoutEffect(() => {
    if (!isDocked || !containerNode) {
      setDockedMeasuredWidth((prev) => (prev === null ? prev : null))
      return
    }

    const updateWidth = (entries?: ResizeObserverEntry[]) => {
      const w = Math.round(
        entries?.[0]?.contentRect.width ?? getStudioRect(containerNode).width,
      )
      setDockedMeasuredWidth((prev) => (prev === w ? prev : w))
    }

    updateWidth()
    const observer = new ResizeObserver((entries) => updateWidth(entries))
    observer.observe(containerNode)
    return () => observer.disconnect()
  }, [isDocked, containerNode])

  usePresenceListenersOnRootElement(containerNode)

  const preventWheelOnContainerRef = useMemo(
    () => preventHorizontalWheelEvents(),
    [],
  )

  const setContainerRef = useCallback(
    (elt: HTMLDivElement | null) => {
      preventWheelOnContainerRef(elt)
      // Ignore ref(null) when React swaps callback identity — avoids update loops.
      if (elt != null) {
        setContainerNode((prev) => (prev === elt ? prev : elt))
      }
    },
    [preventWheelOnContainerRef],
  )

  return usePrism(() => {
    const panelSize = prism.memo(
      'panelSize',
      (): PanelDims => {
        if (isDocked) {
          const width =
            dockedMeasuredWidth && dockedMeasuredWidth > 0
              ? dockedMeasuredWidth
              : dims.width
          const height = sequencerHeight
          const screenY =
            typeof window !== 'undefined'
              ? studioWindowSize().height - height
              : dims.top

          return {
            width,
            height,
            widthWithoutBorder: width - 2,
            heightWithoutBorder: height - 4,
            screenX: 0,
            screenY,
          }
        }

        return {
          width: dims.width,
          height: dims.height,
          widthWithoutBorder: dims.width - 2,
          heightWithoutBorder: dims.height - 4,
          screenX: dims.left,
          screenY: dims.top,
        }
      },
      [dims, isDocked, sequencerHeight, dockedMeasuredWidth, scale],
    )

    const sheet = resolveSequenceEditorSheet({
      fallbackToProjectSheet: true,
    })

    if (!sheet) return <></>

    const panelSizeP = valToAtom('panelSizeP', panelSize).pointer

    // We make a unique key based on the sheet's address, so that
    // <Left /> and <Right />
    // don't have to listen to changes in sheet
    const key = prism.memo('key', () => JSON.stringify(sheet.address), [sheet])

    const layoutP = prism
      .memo(
        'layout',
        () => {
          return sequenceEditorPanelLayout(sheet, panelSizeP, {
            isDocked: fillsSlot,
          })
        },
        [sheet, panelSizeP, fillsSlot],
      )
      .getValue()

    return (
      <SequenceEditorPanelContainer
        layoutP={layoutP}
        sheetKey={key}
        isDocked={fillsSlot}
        setContainerRef={setContainerRef}
      />
    )
  }, [
    dims,
    isDocked,
    fillsSlot,
    sequencerHeight,
    dockedMeasuredWidth,
    setContainerRef,
    scale,
  ])
}

const SequenceEditorPanelContainer: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  sheetKey: string
  isDocked: boolean
  setContainerRef: (elt: HTMLDivElement | null) => void
}> = ({layoutP, sheetKey, isDocked, setContainerRef}) => {
  const graphEditorOpen = useVal(layoutP.graphEditorDims.isOpen)
  const leftWidth = useVal(layoutP.leftDims.width)
  const sheet = useVal(layoutP.sheet)

  return (
    <PanelWrapper
      docked={isDocked}
      showResizers={!isDocked}
      ref={setContainerRef}
      data-tour="sequencer"
    >
      <div className={styles.leftBackground} style={{width: leftWidth}} />
      <FrameStampPositionProvider layoutP={layoutP}>
        <GsapClipPlayheadSync />
        <GsapScrollTriggerLayoutSync />
        <OpenClipPlayheadSync layoutP={layoutP} />
        <PlaybackControls layoutP={layoutP} docked={isDocked} />
        <DopeSheet
          key={sheetKey + '-dopeSheet'}
          layoutP={layoutP}
          isDocked={isDocked}
        />
        {graphEditorOpen && (
          <GraphEditor key={sheetKey + '-graphEditor'} layoutP={layoutP} />
        )}
        <RightOverlay layoutP={layoutP} />
        <SequencerFilterField sheet={sheet} leftWidth={leftWidth} />
        <LeftColumnResizeHandle layoutP={layoutP} leftWidth={leftWidth} />
      </FrameStampPositionProvider>
    </PanelWrapper>
  )
}

export default SequenceEditorPanel

const preventHorizontalWheelEvents = () => {
  let lastNode: null | HTMLElement = null
  const listenerOptions = {
    passive: false,
    capture: false,
  }

  const receiveWheelEvent = (event: WheelEvent) => {
    if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return (node: HTMLElement | null) => {
    if (lastNode !== node && lastNode) {
      lastNode.removeEventListener('wheel', receiveWheelEvent, listenerOptions)
    }
    lastNode = node
    if (node) {
      node.addEventListener('wheel', receiveWheelEvent, listenerOptions)
    }
  }
}
