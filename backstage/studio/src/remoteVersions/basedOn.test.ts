import {basedOn, shortRevision} from './basedOn'

describe('basedOn', () => {
  const history = ['r_c', 'r_b', 'r_a']

  it('is "same" at index 0', () => {
    expect(basedOn('r_c', history)).toEqual({kind: 'same', revision: 'r_c'})
  })

  it('counts revisions behind', () => {
    expect(basedOn('r_a', history)).toEqual({
      kind: 'behind',
      revision: 'r_a',
      revisionsBehind: 2,
    })
  })

  it('is "older" when not in the history', () => {
    expect(basedOn('r_x', history)).toEqual({kind: 'older', revision: 'r_x'})
  })

  it('is unknown without a base revision', () => {
    expect(basedOn(undefined, history)).toEqual({kind: 'unknown'})
  })

  it('shortens revisions to 8 characters', () => {
    expect(shortRevision('r_0123456789')).toBe('r_012345')
  })
})
