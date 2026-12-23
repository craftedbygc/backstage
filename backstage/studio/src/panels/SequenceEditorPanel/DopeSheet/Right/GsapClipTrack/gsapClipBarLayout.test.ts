import {gsapClipBarLayoutInScaledSpace} from './gsapClipBarLayout'

describe('gsapClipBarLayoutInScaledSpace', () => {
  const leftPadding = 10
  const fromUnitSpace = (u: number) => u * 100

  const scaledSpace = {fromUnitSpace, leftPadding}

  test('left edge is the scaled start plus the left padding', () => {
    const {leftPx} = gsapClipBarLayoutInScaledSpace(
      {start: 1, duration: 0.35},
      scaledSpace,
    )
    expect(leftPx).toBe(110)
  })

  test('width spans duration in scaled space', () => {
    const {widthPx} = gsapClipBarLayoutInScaledSpace(
      {start: 2, duration: 0.5},
      scaledSpace,
    )
    expect(widthPx).toBe(fromUnitSpace(0.5))
  })
})
