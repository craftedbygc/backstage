import {placeOfAnchor, placeOfDrag, placeToStyle} from './anchorPane'

const viewport = {width: 1000, height: 800}
const pane = {width: 300, height: 200}
const drag = (left: number, top: number, height = pane.height, startTop = 0) =>
  placeOfDrag({left, top}, {...pane, height}, viewport, startTop)

describe('placeOfAnchor', () => {
  test('a corner keeps the gutter, and clear of what is at the top', () => {
    expect(placeOfAnchor('top-right', 60)).toEqual({
      x: {from: 'right', distance: 10},
      y: {from: 'top', distance: 60},
    })
    expect(placeOfAnchor('bottom-left', 60)).toEqual({
      x: {from: 'left', distance: 10},
      y: {from: 'bottom', distance: 10},
    })
  })

  test('distances, with the default for a side that has none', () => {
    expect(placeOfAnchor({left: 40, bottom: 0}, 60)).toEqual({
      x: {from: 'left', distance: 40},
      y: {from: 'bottom', distance: 0},
    })
    expect(placeOfAnchor({}, 60)).toEqual(placeOfAnchor('top-right', 60))
  })
})

describe('placeOfDrag', () => {
  test('is measured from the nearest sides', () => {
    expect(drag(100, 100)).toEqual({
      x: {from: 'left', distance: 100},
      y: {from: 'top', distance: 100},
    })
    expect(drag(600, 500)).toEqual({
      x: {from: 'right', distance: 100},
      y: {from: 'bottom', distance: 100},
    })
  })

  test('snaps to the gutter and stays in the window', () => {
    expect(drag(20, -50).x.distance).toBe(10)
    expect(drag(20, -50).y).toEqual({from: 'top', distance: 10})
    expect(drag(5000, 580)).toEqual({
      x: {from: 'right', distance: 10},
      y: {from: 'bottom', distance: 10},
    })
  })

  test('against the bottom it grows upwards, also when its bar is high up', () => {
    expect(drag(100, 95, 700).y).toEqual({from: 'bottom', distance: 10})
  })

  test('one too tall for the window moves until only its bar is left', () => {
    expect(drag(100, 500, 2000).y).toEqual({from: 'top', distance: 500})
    expect(drag(100, 5000, 2000).y).toEqual({from: 'top', distance: 766})
  })

  test('one that scrolls where it is does not jump up when dragged', () => {
    expect(drag(101, 500, 600, 500).y).toEqual({from: 'top', distance: 500})
  })
})

test('the style sets only the sides it is measured from', () => {
  const style = placeToStyle(placeOfAnchor('bottom-left', 60), 300, 60)
  expect(style).toMatchObject({top: 'auto', right: 'auto', width: 300})
  expect(style.bottom).toContain('10px')
  // Up to the toolbar
  expect(style.maxHeight).toContain('100% - 70px')
})
