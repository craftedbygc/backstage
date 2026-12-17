import {
  fuzzyMatch,
  matchesOutlineQuery,
  splitByMatchIndices,
} from './outlineSearchMatcher'

describe('outlineSearchMatcher', () => {
  test('empty query matches everything', () => {
    expect(fuzzyMatch('', 'anything')).toEqual({score: 0, indices: []})
    expect(matchesOutlineQuery('   ', 'x')).toBe(true)
  })

  test('subsequence, case-insensitive', () => {
    expect(fuzzyMatch('cbx', 'Camera / BoxMesh')?.indices).toEqual([0, 9, 11])
    expect(matchesOutlineQuery('CAM', 'camera')).toBe(true)
  })

  test('order matters and missing chars fail', () => {
    expect(matchesOutlineQuery('ba', 'abc')).toBe(false)
    expect(matchesOutlineQuery('abz', 'abc')).toBe(false)
  })

  test('contiguous matches outrank scattered ones', () => {
    const tight = fuzzyMatch('box', 'box')!
    const loose = fuzzyMatch('box', 'b_o_x_long')!
    expect(tight.score).toBeGreaterThan(loose.score)
  })

  test('splitByMatchIndices groups segments', () => {
    expect(splitByMatchIndices('abcd', [1, 2])).toEqual([
      {text: 'a', matched: false},
      {text: 'bc', matched: true},
      {text: 'd', matched: false},
    ])
  })
})
