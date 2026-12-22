import {formatChangedValue, listChangedProps} from './changedProps'

const track = (positions: number[]) => ({
  type: 'BasicKeyframedTrack',
  keyframes: positions.map((position, i) => ({
    id: `k${i}`,
    value: i,
    position,
    handles: [0.5, 1, 0.5, 0],
    connectedRight: true,
  })),
})

test('lists static values by object and prop path, old and new', () => {
  const base = {
    sheetsById: {
      Home: {
        staticOverrides: {
          byObject: {
            'Hero / title': {opacity: 0, position: {x: 1, y: 24}},
          },
        },
      },
    },
  }
  const state = {
    sheetsById: {
      Home: {
        staticOverrides: {
          byObject: {
            'Hero / title': {opacity: 1, position: {x: 1, y: 0}},
            'Hero / image': {scale: 1.04},
          },
        },
      },
    },
  }
  expect(listChangedProps(base, state)).toEqual([
    {
      sheetId: 'Home',
      objectKey: 'Hero / image',
      path: 'scale',
      kind: 'value',
      from: '—',
      to: '1.04',
    },
    {
      sheetId: 'Home',
      objectKey: 'Hero / title',
      path: 'opacity',
      kind: 'value',
      from: '0',
      to: '1',
    },
    {
      sheetId: 'Home',
      objectKey: 'Hero / title',
      path: 'position.y',
      kind: 'value',
      from: '24',
      to: '0',
    },
  ])
  expect(listChangedProps(base, base)).toEqual([])
})

test('a sequenced prop is one change, by its decoded path', () => {
  const seq = (tracks: Record<string, unknown>, length = 10) => ({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      length,
      subUnitsPerUnit: 60,
      tracksByObject: {
        Box: {
          trackIdByPropPath: Object.fromEntries(
            Object.keys(tracks).map((p) => [JSON.stringify(p.split('.')), p]),
          ),
          trackData: tracks,
        },
      },
    },
  })
  const base = {sheetsById: {S: seq({'position.x': track([0, 1])})}}
  const state = {
    sheetsById: {
      S: {
        ...seq({'position.x': track([0, 1, 2]), opacity: track([0])}, 12),
        // The same prop changed statically too: still one row.
        staticOverrides: {byObject: {Box: {position: {x: 5}}}},
      },
    },
  }
  expect(listChangedProps(base, state)).toEqual([
    {
      sheetId: 'S',
      path: 'sequence.length',
      kind: 'value',
      from: '10',
      to: '12',
    },
    {
      sheetId: 'S',
      objectKey: 'Box',
      path: 'opacity',
      kind: 'keyframes',
      from: '—',
      to: '1 key',
    },
    {
      sheetId: 'S',
      objectKey: 'Box',
      path: 'position.x',
      kind: 'keyframes',
      from: '2 keys',
      to: '3 keys',
    },
  ])
})

test('a colour is one value', () => {
  const at = (r: number) => ({
    sheetsById: {
      S: {staticOverrides: {byObject: {Box: {fill: {r, g: 0, b: 0, a: 1}}}}},
    },
  })
  expect(listChangedProps(at(0), at(1))).toEqual([
    {
      sheetId: 'S',
      objectKey: 'Box',
      path: 'fill',
      kind: 'value',
      from: '#000000',
      to: '#ff0000',
    },
  ])
})

test('variant overrides name their variant', () => {
  const state = {
    sheetsById: {
      S: {
        staticOverrides: {byObject: {}},
        staticOverridesByVariant: {mobile: {byObject: {Box: {x: 2}}}},
      },
    },
  }
  expect(listChangedProps(undefined, state)).toEqual([
    {
      sheetId: 'S',
      objectKey: 'Box',
      path: '[mobile].x',
      kind: 'value',
      from: '—',
      to: '2',
    },
  ])
})

test('keyframe changes name their variant, one row per variant', () => {
  const seq = (positions: number[]) => ({
    type: 'PositionalSequence',
    length: 10,
    subUnitsPerUnit: 60,
    tracksByObject: {
      Box: {
        trackIdByPropPath: {'["pos","x"]': 't'},
        trackData: {t: track(positions)},
      },
    },
  })
  const at = (
    desktop: number[],
    mobile: number[],
    overrides: {base?: number; mobile?: number} = {},
  ) => ({
    sheetsById: {
      S: {
        staticOverrides: {byObject: {Box: {pos: {x: overrides.base ?? 0}}}},
        staticOverridesByVariant: {
          mobile: {byObject: {Box: {pos: {x: overrides.mobile ?? 0}}}},
        },
        sequencesById: {default: seq(desktop), mobile: seq(mobile)},
      },
    },
  })
  const rows = (state: ReturnType<typeof at>) =>
    listChangedProps(at([0], [0]), state).map((c) => [c.path, c.kind, c.to])

  expect(rows(at([0, 1], [0, 1, 2]))).toEqual([
    ['[mobile].pos.x', 'keyframes', '3 keys'],
    ['pos.x', 'keyframes', '2 keys'],
  ])
  // A static change joins its own variant's row only.
  expect(rows(at([0], [0, 1], {base: 5, mobile: 6}))).toEqual([
    ['[mobile].pos.x', 'keyframes', '2 keys'],
    ['pos.x', 'value', '5'],
  ])
})

test('formats values for display', () => {
  expect(formatChangedValue(0.123456)).toBe('0.123')
  expect(formatChangedValue(-0.0001)).toBe('0')
  expect(formatChangedValue(undefined)).toBe('—')
  expect(formatChangedValue(true)).toBe('true')
  expect(formatChangedValue('ease-out')).toBe('ease-out')
  expect(formatChangedValue({r: 1, g: 0, b: 0, a: 1})).toBe('#ff0000')
  expect(formatChangedValue({from: 0, to: 1, ease: 'power2.out'})).toBe(
    '{"from":0,"to":1,"ease"…',
  )
})

test('an untouched default sequence left by a reset is not a change', () => {
  const base = {sheetsById: {Home: {staticOverrides: {byObject: {}}}}}
  const state = {
    sheetsById: {
      Home: {
        staticOverrides: {byObject: {}},
        sequencesById: {
          default: {
            type: 'PositionalSequence',
            length: 10,
            subUnitsPerUnit: 60,
            tracksByObject: {
              'Box / 0': {trackData: {}, trackIdByPropPath: {}},
            },
          },
        },
      },
    },
  }
  expect(listChangedProps(base, state)).toEqual([])
})
