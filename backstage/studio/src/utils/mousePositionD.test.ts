/*
 * @jest-environment jsdom
 */
import mousePositionD from './mousePositionD'

describe('mousePositionD', () => {
  it('keeps what was under the pointer after the event has finished dispatching', () => {
    const untap = mousePositionD.keepHot()
    const el = document.createElement('div')
    document.body.appendChild(el)
    try {
      el.dispatchEvent(
        new MouseEvent('pointermove', {bubbles: true, clientX: 7, clientY: 9}),
      )
      const pos = mousePositionD.getValue()!
      expect([pos.clientX, pos.clientY]).toEqual([7, 9])
      expect(pos.path).toContain(el)
    } finally {
      untap()
      el.remove()
    }
  })
})
