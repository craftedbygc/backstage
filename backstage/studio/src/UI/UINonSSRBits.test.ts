/*
 * @jest-environment jsdom
 */
import UINonSSRBits from './UINonSSRBits'

describe('UINonSSRBits', () => {
  it('keeps wheel and touch events inside Studio from the host page', () => {
    const bits = new UINonSSRBits()
    document.body.appendChild(bits.containerEl)
    const inside = document.createElement('div')
    bits.containerShadow.appendChild(inside)

    for (const type of ['wheel', 'touchstart', 'touchmove', 'touchend']) {
      const onTarget = jest.fn()
      const onWindow = jest.fn()
      inside.addEventListener(type, onTarget)
      window.addEventListener(type, onWindow)

      const event = new Event(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
      })
      inside.dispatchEvent(event)

      expect(onTarget).toHaveBeenCalled()
      expect(onWindow).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
      window.removeEventListener(type, onWindow)
    }
    bits.containerEl.remove()
  })
})
