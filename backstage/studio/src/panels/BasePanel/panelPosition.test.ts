import {panelDimsToPanelPosition} from './BasePanel'
import {panelPositionToEdges} from './common'

const roundTrip = (
  dims: {left: number; top: number; width: number; height: number},
  saveIn: {width: number; height: number},
  readIn: {width: number; height: number},
  unit: 'px' | 'fraction',
) => panelPositionToEdges(panelDimsToPanelPosition(dims, saveIn, unit), readIn)

describe('panel positions', () => {
  const big = {width: 1600, height: 1000}
  const small = {width: 1000, height: 700}

  it('px: a right-side pane keeps its size and right gutter', () => {
    const dims = {left: 1246, top: 64, width: 344, height: 560}
    expect(roundTrip(dims, big, small, 'px')).toEqual({
      left: 1000 - 354,
      right: 990,
      top: 64,
      bottom: 624,
    })
  })

  it('px: a left-side pane keeps its pixels', () => {
    const dims = {left: 10, top: 64, width: 248, height: 300}
    expect(roundTrip(dims, big, small, 'px')).toEqual({
      left: 10,
      right: 258,
      top: 64,
      bottom: 364,
    })
  })

  it('px: a bottom-side pane keeps its bottom gutter', () => {
    const dims = {left: 10, top: 700, width: 248, height: 290}
    const edges = roundTrip(dims, big, small, 'px')
    expect(edges.bottom).toBe(690)
    expect(edges.bottom - edges.top).toBe(290)
  })

  it('px autoHeight: measured from the top, and marked', () => {
    const dims = {left: 10, top: 700, width: 248, height: 290}
    const position = panelDimsToPanelPosition(dims, big, 'px', true)
    expect(position.autoHeight).toBe(true)
    expect(position.edges.top).toEqual({from: 'screenTop', distance: 700})
    expect(panelDimsToPanelPosition(dims, big, 'px').autoHeight).toBe(undefined)
  })

  it('fraction: the pane scales with the window', () => {
    const dims = {left: 800, top: 0, width: 400, height: 500}
    expect(roundTrip(dims, big, small, 'fraction')).toEqual({
      left: 500,
      right: 750,
      top: 0,
      bottom: 350,
    })
  })

  it('reads a stored fraction position for a px pane', () => {
    const fraction = panelDimsToPanelPosition(
      {left: 1246, top: 64, width: 344, height: 560},
      big,
    )
    expect(fraction.unit).toBeUndefined()
    expect(panelPositionToEdges(fraction, big)).toEqual({
      left: 1246,
      right: 1590,
      top: 64,
      bottom: 624,
    })
  })
})

describe('panel positions, tall panes', () => {
  it('px: anchors vertically by the bar', () => {
    // Stored 532px tall at top 80 in a 400px window: it runs past the
    // window, but its bar is in the top half, so it stays top-anchored.
    const position = panelDimsToPanelPosition(
      {left: 526, top: 80, width: 344, height: 532},
      {width: 900, height: 400},
      'px',
    )
    expect(position.edges.top).toEqual({from: 'screenTop', distance: 80})
  })
})
