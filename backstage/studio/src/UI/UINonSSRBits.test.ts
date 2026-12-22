/*
 * @jest-environment jsdom
 */
import UINonSSRBits from './UINonSSRBits'

describe('UINonSSRBits', () => {
  it("marks Studio's root so a host page's Lenis leaves its panes alone", () => {
    const bits = new UINonSSRBits()
    expect(bits.containerEl.hasAttribute('data-lenis-prevent')).toBe(true)
  })
})
