import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import type {DockedLayoutSizes} from '@unseenco/backstage/studio/store/types/historic'
import {notifyDockedToggle} from '@unseenco/backstage/studio/UI/dockedViewport'
import React, {useContext, useLayoutEffect, useMemo} from 'react'
import useWindowSize from '@unseenco/backstage/studio/utils/useWindowSize'
import {
  DEFAULT_DOCKED_DETAILS_WIDTH,
  DEFAULT_DOCKED_OUTLINE_WIDTH,
  DEFAULT_DOCKED_PANES_WIDTH,
  DEFAULT_DOCKED_SEQUENCER_HEIGHT,
  DOCKED_PANE_GAP,
  DOCKED_TOOLBAR_HEIGHT,
  MAX_DOCKED_PANES_WIDTH,
  maxDockedPanesWidth,
} from './dockedLayoutConstants'
import {dockedToolbarHeightB} from './dockedToolbarHeight'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

type ViewportInsets = {
  top: number
  left: number
  right: number
  bottom: number
}

type LayoutModeContextValue = {
  mode: 'floating' | 'docked'
  isDocked: boolean
  /**
   * What's around a pane draws its card and title bar: a docked slot, or a
   * merged pane, whose tabs hold it.
   */
  fillsSlot: boolean
  /** In a merged pane: where its content is, in the window. */
  slotDims?: {left: number; top: number; width: number; height: number}
  toolbarHeight: number
  viewportInsets: ViewportInsets
  outlineWidth: number
  detailsWidth: number
  /** The side column of extension panes; 0 while none is docked. */
  panesWidth: number
  /** The widest `panesWidth` can be in this window. */
  maxPanesWidth: number
  sequencerHeight: number
  viewportWidth: number
  viewportHeight: number
}

const LayoutModeContext = React.createContext<LayoutModeContextValue>({
  mode: 'floating',
  isDocked: false,
  fillsSlot: false,
  toolbarHeight: DOCKED_TOOLBAR_HEIGHT,
  viewportInsets: {top: 0, left: 0, right: 0, bottom: 0},
  outlineWidth: 0,
  detailsWidth: 0,
  panesWidth: 0,
  maxPanesWidth: MAX_DOCKED_PANES_WIDTH,
  sequencerHeight: 0,
  viewportWidth: 0,
  viewportHeight: 0,
})

export const useLayoutMode = () => useContext(LayoutModeContext)

/** For the panes in a merged pane's tabs. */
export const PaneSlotProvider: React.FC<{
  dims: NonNullable<LayoutModeContextValue['slotDims']>
  children: React.ReactNode
}> = ({dims, children}) => {
  const layout = useLayoutMode()
  const value = useMemo(
    () => ({...layout, fillsSlot: true, slotDims: dims}),
    [layout, dims],
  )
  return (
    <LayoutModeContext.Provider value={value}>
      {children}
    </LayoutModeContext.Provider>
  )
}

export const LayoutModeProvider: React.FC<{
  children: React.ReactNode
}> = ({children}) => {
  const dockedMode = isDockedMode(
    useVal(getStudio().atomP.ahistoric.dockedMode),
  )
  const dockedLayout = useVal(getStudio().atomP.historic.dockedLayout)
  const pinOutline = useVal(getStudio().atomP.ahistoric.pinOutline) ?? true
  const pinDetails = useVal(getStudio().atomP.ahistoric.pinDetails) ?? true
  const pinSequenceEditor = isBackstageLiteStudio()
    ? false
    : (useVal(getStudio().atomP.ahistoric.pinSequenceEditor) ?? true)
  const hasDockedPanes =
    useVal(getStudio().paneManager.dockedPanesD).length > 0 && dockedMode
  const windowSize = useWindowSize(800, 600)
  const measuredToolbarHeight = useVal(dockedToolbarHeightB.prism)

  const value = useMemo((): LayoutModeContextValue => {
    const dockedSizes: Required<DockedLayoutSizes> = {
      outlineWidth: dockedLayout?.outlineWidth ?? DEFAULT_DOCKED_OUTLINE_WIDTH,
      detailsWidth: dockedLayout?.detailsWidth ?? DEFAULT_DOCKED_DETAILS_WIDTH,
      panesWidth: dockedLayout?.panesWidth ?? DEFAULT_DOCKED_PANES_WIDTH,
      sequencerHeight:
        dockedLayout?.sequencerHeight ?? DEFAULT_DOCKED_SEQUENCER_HEIGHT,
    }

    const outlineWidth = pinOutline ? dockedSizes.outlineWidth : 0
    const detailsWidth = pinDetails ? dockedSizes.detailsWidth : 0
    const sequencerHeight = pinSequenceEditor ? dockedSizes.sequencerHeight : 0

    const toolbarHeight = dockedMode
      ? measuredToolbarHeight
      : DOCKED_TOOLBAR_HEIGHT

    // The page sits in the viewport card: inside the tray's outer gutter and
    // one gutter away from each pane that's showing.
    const gap = dockedMode ? DOCKED_PANE_GAP : 0
    const left = gap + (outlineWidth > 0 ? outlineWidth + gap : 0)
    const rightOfPanes = gap + (detailsWidth > 0 ? detailsWidth + gap : 0)
    const maxPanesWidth = maxDockedPanesWidth(
      windowSize.width - left - rightOfPanes - gap,
    )
    const panesWidth = hasDockedPanes
      ? Math.min(dockedSizes.panesWidth, maxPanesWidth)
      : 0
    const viewportInsets: ViewportInsets = {
      top: gap + toolbarHeight + gap,
      left,
      right: rightOfPanes + (panesWidth > 0 ? panesWidth + gap : 0),
      bottom: gap + (sequencerHeight > 0 ? sequencerHeight + gap : 0),
    }

    const viewportWidth = Math.max(
      0,
      windowSize.width - viewportInsets.left - viewportInsets.right,
    )
    const viewportHeight = Math.max(
      0,
      windowSize.height - viewportInsets.top - viewportInsets.bottom,
    )

    return {
      mode: dockedMode ? 'docked' : 'floating',
      isDocked: dockedMode,
      fillsSlot: dockedMode,
      toolbarHeight,
      viewportInsets,
      outlineWidth,
      detailsWidth,
      panesWidth,
      maxPanesWidth,
      sequencerHeight,
      viewportWidth,
      viewportHeight,
    }
  }, [
    dockedMode,
    hasDockedPanes,
    dockedLayout,
    pinOutline,
    pinDetails,
    pinSequenceEditor,
    windowSize.width,
    windowSize.height,
    measuredToolbarHeight,
  ])

  useLayoutEffect(() => {
    notifyDockedToggle(dockedMode)
  }, [dockedMode])

  return (
    <LayoutModeContext.Provider value={value}>
      {children}
    </LayoutModeContext.Provider>
  )
}
