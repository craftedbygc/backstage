import {resolveScrollTriggerAnimation} from './scrollTriggerGuards'

describe('scrollTriggerGuards', () => {
  test('resolveScrollTriggerAnimation reads animation and vars', () => {
    const tween = {pause: () => {}}
    expect(
      resolveScrollTriggerAnimation({start: 0, end: 1, animation: tween}),
    ).toBe(tween)
    expect(
      resolveScrollTriggerAnimation({
        start: 0,
        end: 1,
        vars: {animation: tween},
      }),
    ).toBe(tween)
  })
})
