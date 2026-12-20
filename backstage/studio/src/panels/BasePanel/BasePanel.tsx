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
import {clampFloatingPanePosition, floatingPaneGutter} from './common'

type PanelStuff = {
  panelId: UIPanelId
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
  /** `dims` before the height is capped to the window, for drags to store. */
  storedDims: {
    width: number
    height: number
    top: number
    left: number
  }
  boundsHighlighted: boolean
  addBoundsHighlightLock: () => VoidFn
}

export type PanelPositionUnit = 'fraction' | 'px'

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

/**
 * A stored position's edges in pixels from the window's top left, for a
 * window of `windowDims`. Reads either unit.
 */
export const panelPositionToEdges = (
  {edges, unit}: PanelPosition,
  windowDims: {height: number; width: number},
): {left: number; right: number; top: number; bottom: number} => {
  const toPx = (distance: number, size: number) =>
    unit === 'px' ? distance : size * distance
  const fromStart = (
    edge: {from: string; distance: number},
    start: string,
    size: number,
  ) =>
    Math.floor(
      edge.from === start
        ? toPx(edge.distance, size)
        : size - toPx(edge.distance, size),
    )
  return {
    left: fromStart(edges.left, 'screenLeft', windowDims.width),
    right: fromStart(edges.right, 'screenLeft', windowDims.width),
    top: fromStart(edges.top, 'screenTop', windowDims.height),
    bottom: fromStart(edges.bottom, 'screenTop', windowDims.height),
  }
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

    const left = Math.max(dims.left, minLeft)
    const top = Math.max(dims.top, minTop)
    const width = Math.min(dims.width, maxRight - left)
    const height = Math.min(dims.height, maxBottom - top)

    return {left, top, width, height}
  }

  const {stuff} = usePrism(() => {
    if (overrideDims) {
      const stuff: PanelStuff = {
        dims: overrideDims,
        storedDims: overrideDims,
        panelId,
        minDims,
        positionUnit,
        autoHeight: false,
        maxHeight: Infinity,
        boundsHighlighted,
        addBoundsHighlightLock,
      }
      return {stuff}
    }

    const position =
      val(getStudio()!.atomP.historic.panelPositions[panelId]) ??
      defaultPosition
    const {left, right, top, bottom} = panelPositionToEdges(
      position,
      windowSize,
    )
    // A px pane is content-sized until its height is resized. One stored
    // before px positions was content-sized too.
    const autoHeight =
      positionUnit === 'px' &&
      (position.unit !== 'px' || position.autoHeight === true)

    const width = Math.max(right - left, minDims.width)
    const height = Math.max(bottom - top, minDims.height)

    // memo-ing dims so its ref can be used as a cache key
    const {dims, storedDims, maxHeight} = prism.memo(
      'dims',
      () => {
        const storedDims = clampDimsToViewport({width, left, top, height})
        if (positionUnit !== 'px' || isDocked) {
          return {storedDims, dims: storedDims, maxHeight: Infinity}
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
      panelId,
      minDims,
      positionUnit,
      autoHeight,
      maxHeight,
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
  ])

  return <PanelContext.Provider value={stuff}>{children}</PanelContext.Provider>
}

export default BasePanel
