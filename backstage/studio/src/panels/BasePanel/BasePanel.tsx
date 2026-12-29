import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import useLockSet from '@unseenco/backstage/studio/uiComponents/useLockSet'
import React, {useContext} from 'react'
import useWindowSize from '@unseenco/backstage/studio/utils/useWindowSize'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {mergedIdOf} from './mergedPanesState'
import {
  clampFloatingPanePosition,
  floatingPaneBarHeight,
  floatingPaneGutter,
  panelPositionToEdges,
} from './common'

export type PanelStuff = {
  panelId: UIPanelId
  /** What its position is stored under: another id once it's been merged. */
  positionId: UIPanelId
  /** A card over the page, not one filling a slot. */
  isFloating: boolean
  dims: {
    width: number
    height: number
    top: number
    left: number
  }
  minDims: {
    width: number
    height: number
  }
  /** How drags and resizes store this pane's position. */
  positionUnit: PanelPositionUnit
  /**
   * The pane is as tall as its content (up to `maxHeight`) until its height
   * is resized. `dims.height` is then only a stand-in: measure the pane.
   */
  autoHeight: boolean
  /** The tallest the pane may draw: its bar's top to the window's bottom. */
  maxHeight: number
  /** The widest it may get from its left edge: docked, to the viewport's right. */
  maxWidth: number
  /** `dims` before the height is capped to the window, for drags to store. */
  storedDims: {
    width: number
    height: number
    top: number
    left: number
  }
  /** Its width without what `minDims` adds (see `MergedPane`). */
  storedWidth: number
  boundsHighlighted: boolean
  addBoundsHighlightLock: () => VoidFn
}

type PanelPositionUnit = 'fraction' | 'px'

/**
 * Stores `dims` as a panel position. In `'fraction'` each edge is a share of
 * the window, measured from its nearer side. In `'px'` both horizontal edges
 * are measured from the side the pane's centre is nearer, and both vertical
 * ones from the side its bar is nearer, so the pane keeps its size and stays put against that side
 * when the window resizes. With `autoHeight` (px only) the pane is measured
 * from the top and stays as tall as its content.
 */
export const panelDimsToPanelPosition = (
  dims: PanelStuff['dims'],
  windowDims: {height: number; width: number},
  unit: PanelPositionUnit = 'fraction',
  autoHeight: boolean = false,
): PanelPosition => {
  if (unit === 'px') {
    const fromRight = dims.left + dims.width / 2 > windowDims.width / 2
    // Vertically by the bar: a stored height may run past the window.
    const fromBottom = !autoHeight && dims.top > windowDims.height / 2
    const right = dims.left + dims.width
    const bottom = dims.top + dims.height
    return {
      unit: 'px',
      ...(autoHeight ? {autoHeight: true} : {}),
      edges: {
        left: fromRight
          ? {from: 'screenRight', distance: windowDims.width - dims.left}
          : {from: 'screenLeft', distance: dims.left},
        right: fromRight
          ? {from: 'screenRight', distance: windowDims.width - right}
          : {from: 'screenLeft', distance: right},
        top: fromBottom
          ? {from: 'screenBottom', distance: windowDims.height - dims.top}
          : {from: 'screenTop', distance: dims.top},
        bottom: fromBottom
          ? {from: 'screenBottom', distance: windowDims.height - bottom}
          : {from: 'screenTop', distance: bottom},
      },
    }
  }

  const left = dims.left / windowDims.width
  const right = (dims.left + dims.width) / windowDims.width
  const top = dims.top / windowDims.height
  const bottom = (dims.height + dims.top) / windowDims.height

  const position: PanelPosition = {
    edges: {
      left:
        left <= 0.5
          ? {from: 'screenLeft', distance: left}
          : {from: 'screenRight', distance: 1 - left},

      right:
        right <= 0.5
          ? {from: 'screenLeft', distance: right}
          : {from: 'screenRight', distance: 1 - right},

      top:
        top <= 0.5
          ? {from: 'screenTop', distance: top}
          : {from: 'screenBottom', distance: 1 - top},

      bottom:
        bottom <= 0.5
          ? {from: 'screenTop', distance: bottom}
          : {from: 'screenBottom', distance: 1 - bottom},
    },
  }

  return position
}

const PanelContext = React.createContext<PanelStuff>(null as $IntentionalAny)

export const usePanel = () => useContext(PanelContext)

const BasePanel: React.FC<{
  panelId: UIPanelId
  defaultPosition: PanelPosition
  minDims: {width: number; height: number}
  overrideDims?: PanelStuff['dims']
  /**
   * `'px'` keeps the pane's size, and its offset from the window side it's
   * nearer, when the window resizes. Defaults to `'fraction'` (the pane
   * scales with the window).
   */
  positionUnit?: PanelPositionUnit
  children: React.ReactNode
}> = ({
  panelId,
  children,
  defaultPosition,
  minDims,
  overrideDims,
  positionUnit = 'fraction',
}) => {
  const windowSize = useWindowSize(800, 200)
  const [boundsHighlighted, addBoundsHighlightLock] = useLockSet()
  const {isDocked, viewportInsets} = useLayoutMode()

  const clampDimsToViewport = (
    dims: PanelStuff['dims'],
  ): PanelStuff['dims'] => {
    if (!isDocked) {
      // Floating: keep the pane's bar grabbable, so a pane moved before the
      // window shrank can still be dragged back.
      return {...dims, ...clampFloatingPanePosition(dims, dims.width)}
    }

    const minLeft = viewportInsets.left
    const minTop = viewportInsets.top
    const maxRight = windowSize.width - viewportInsets.right
    const maxBottom = windowSize.height - viewportInsets.bottom

    // Moved back in from the right, where the docked columns are. Its height is
    // cut instead, but its bar stays in view.
    const width = Math.min(dims.width, maxRight - minLeft)
    const left = Math.max(Math.min(dims.left, maxRight - width), minLeft)
    const top = Math.max(
      Math.min(dims.top, maxBottom - floatingPaneBarHeight),
      minTop,
    )
    const height = Math.min(dims.height, maxBottom - top)

    return {left, top, width, height}
  }

  const {stuff} = usePrism(() => {
    if (overrideDims) {
      const stuff: PanelStuff = {
        dims: overrideDims,
        storedDims: overrideDims,
        storedWidth: overrideDims.width,
        panelId,
        positionId: panelId,
        isFloating: false,
        minDims,
        positionUnit,
        autoHeight: false,
        maxHeight: Infinity,
        maxWidth: Infinity,
        boundsHighlighted,
        addBoundsHighlightLock,
      }
      return {stuff}
    }

    const {atomP} = getStudio()
    // The one pane of a merged one that's still open sits where that was.
    const mergedPanes = val(atomP.ahistoric.mergedPanes)
    const mergedId = mergedIdOf(mergedPanes, panelId)
    const positionId = mergedId ?? panelId
    const position =
      val(atomP.historic.panelPositions[positionId]) ??
      (mergedId ? mergedPanes![mergedId]!.origin : defaultPosition)
    const edges = panelPositionToEdges(position, windowSize)
    const {right, top, bottom} = edges
    // A px pane is content-sized until its height is resized. One stored
    // before px positions was content-sized too.
    const autoHeight =
      positionUnit === 'px' &&
      (position.unit !== 'px' || position.autoHeight === true)

    const width = Math.max(right - edges.left, minDims.width)
    // A merged pane is wider while a tab needs it: keep that in the window.
    const isWidened = positionUnit === 'px' && width > right - edges.left
    const left = isWidened
      ? Math.min(edges.left, Math.max(windowSize.width - width, 0))
      : edges.left
    const height = Math.max(bottom - top, minDims.height)

    // memo-ing dims so its ref can be used as a cache key
    const {dims, storedDims, maxHeight} = prism.memo(
      'dims',
      () => {
        const storedDims = clampDimsToViewport({width, left, top, height})
        if (positionUnit !== 'px') {
          return {storedDims, dims: storedDims, maxHeight: Infinity}
        }
        if (isDocked) {
          const bottom = windowSize.height - viewportInsets.bottom
          return {
            storedDims,
            dims: storedDims,
            maxHeight: bottom - storedDims.top,
          }
        }
        // Never taller than the window below the pane's top.
        const maxHeight = Math.max(
          windowSize.height - Math.max(storedDims.top, 0) - floatingPaneGutter,
          minDims.height,
        )
        return {
          storedDims,
          dims: {
            ...storedDims,
            height: Math.min(storedDims.height, maxHeight),
          },
          maxHeight,
        }
      },
      // The window size too: a pane anchored to the left or top keeps its
      // pixels, but its clamp still depends on the window.
      [
        width,
        left,
        top,
        height,
        isDocked,
        viewportInsets,
        windowSize,
        positionUnit,
        minDims.height,
      ],
    )

    const stuff: PanelStuff = {
      dims,
      storedDims,
      storedWidth: isWidened ? right - edges.left : storedDims.width,
      panelId,
      positionId,
      isFloating: true,
      minDims,
      positionUnit,
      autoHeight,
      maxHeight,
      maxWidth: isDocked
        ? windowSize.width - viewportInsets.right - dims.left
        : Infinity,
      boundsHighlighted,
      addBoundsHighlightLock,
    }
    return {stuff}
  }, [
    panelId,
    windowSize,
    boundsHighlighted,
    addBoundsHighlightLock,
    overrideDims,
    isDocked,
    viewportInsets,
    positionUnit,
    defaultPosition,
    minDims.width,
    minDims.height,
  ])

  return <PanelContext.Provider value={stuff}>{children}</PanelContext.Provider>
}

export default BasePanel
