import {RateLimiter} from './limits'

describe('RateLimiter', () => {
  it('allows up to the limit and then refuses', () => {
    const limiter = new RateLimiter(1000)
    const limits = [{key: 'a', limit: 2}]
    expect(limiter.tryHit(limits, 0)).toBe(true)
    expect(limiter.tryHit(limits, 1)).toBe(true)
    expect(limiter.tryHit(limits, 2)).toBe(false)
    expect(limiter.tryHit(limits, 3)).toBe(false)
  })

  it('slides the window', () => {
    const limiter = new RateLimiter(1000)
    const limits = [{key: 'a', limit: 2}]
    expect(limiter.tryHit(limits, 0)).toBe(true)
    expect(limiter.tryHit(limits, 500)).toBe(true)
    expect(limiter.tryHit(limits, 999)).toBe(false)
    // The hit at 0 has left the window, the one at 500 has not.
    expect(limiter.tryHit(limits, 1001)).toBe(true)
    expect(limiter.tryHit(limits, 1002)).toBe(false)
    expect(limiter.tryHit(limits, 1501)).toBe(true)
  })

  it('keeps keys separate', () => {
    const limiter = new RateLimiter(1000)
    expect(limiter.tryHit([{key: 'a', limit: 1}], 0)).toBe(true)
    expect(limiter.tryHit([{key: 'a', limit: 1}], 1)).toBe(false)
    expect(limiter.tryHit([{key: 'b', limit: 1}], 2)).toBe(true)
  })

  it('counts nothing when any of several limits is full', () => {
    const limiter = new RateLimiter(1000)
    const person = {key: 'p', limit: 1}
    const site = {key: 's', limit: 3}
    expect(limiter.tryHit([person, site], 0)).toBe(true)
    // The person is full: refused, and the site must not be charged.
    expect(limiter.tryHit([person, site], 1)).toBe(false)
    expect(limiter.tryHit([person, site], 2)).toBe(false)
    // So the site still has two of its three left for other people.
    expect(limiter.tryHit([{key: 'q', limit: 1}, site], 3)).toBe(true)
    expect(limiter.tryHit([{key: 'r', limit: 1}, site], 4)).toBe(true)
    expect(limiter.tryHit([{key: 'u', limit: 1}, site], 5)).toBe(false)
  })
})
