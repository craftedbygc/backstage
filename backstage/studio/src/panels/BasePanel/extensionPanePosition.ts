import type {PaneClassDefinition} from '@unseenco/backstage/studio/BackstageStudio'
import type {PanelPosition} from '@unseenco/backstage/studio/store/types'
import {studioWindowSize} from '@unseenco/backstage/studio/styles/studioScale'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {
  floatingPaneGutter,
  panelPositionToEdges,
  paneViewportSize,
} from './common'

type Definition = Pick<
  PaneClassDefinition,
  'defaultSize' | 'minSize' | 'defaultPosition'
>

const defaultSize = {width: 320, height: 400}
const defaultMinSize = {width: 220, height: 120}

/** How far a pane moves to not cover the one before it. */
const cascadeStep = 24

export const paneMinSize = ({minSize}: Definition) => minSize ?? defaultMinSize

/**
 * Where a pane opens until it's dragged: below the toolbar, beside the floating
 * outline or details, or in the middle of the window. Each `cascade` step is
 * down and away from that side.
 */
export function paneDefaultPosition(
  definition: Definition,
  cascade: number = 0,
): PanelPosition {
  const min = paneMinSize(definition)
  const size = definition.defaultSize ?? defaultSize
  const autoHeight = size.height === 'auto'
  const width = Math.max(size.width, min.width)
  const height = Math.max(
    size.height === 'auto' ? defaultSize.height : size.height,
    min.height,
  )
  const offset = cascade * cascadeStep
  const belowToolbar =
    studioTokenDefaults.toolbarHeight + floatingPaneGutter * 2

  let top = belowToolbar
  let edge: 'screenLeft' | 'screenRight' = 'screenLeft'
  let near: number
  if (definition.defaultPosition === 'right') {
    edge = 'screenRight'
    near = studioTokenDefaults.detailsWidth + floatingPaneGutter * 2
  } else if (definition.defaultPosition === 'center') {
    const viewport = paneViewportSize()
    near = Math.max(Math.round((viewport.width - width) / 2), 0)
    top = Math.max(Math.round((viewport.height - height) / 2), belowToolbar)
  } else {
    near = studioTokenDefaults.outlineWidth + floatingPaneGutter * 2
  }
  near += offset
  top += offset

  const [left, right] =
    edge === 'screenLeft' ? [near, near + width] : [near + width, near]
  return {
    unit: 'px',
    ...(autoHeight ? {autoHeight: true} : {}),
    edges: {
      left: {from: edge, distance: left},
      right: {from: edge, distance: right},
      top: {from: 'screenTop', distance: top},
      bottom: {from: 'screenTop', distance: top + height},
    },
  }
}

/** The first cascade step at which a new pane's corner isn't on another's. */
export function freePaneCascade(
  definition: Definition,
  others: PanelPosition[],
): number {
  const windowSize = studioWindowSize()
  const corner = (position: PanelPosition) => {
    const {left, top} = panelPositionToEdges(position, windowSize)
    return `${left},${top}`
  }
  const taken = new Set(others.map(corner))
  let cascade = 0
  while (taken.has(corner(paneDefaultPosition(definition, cascade)))) cascade++
  return cascade
}
