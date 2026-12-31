/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'

// Lite reads no tracks.
const itFull = process.env.BACKSTAGE_LITE_TEST === '1' ? it.skip : it

let id = 0
const createSheet = (sheetsById: {}) => {
  const sheet = getProject('Variant static values ' + id++, {
    state: {
      sheetsById,
      definitionVersion: '0.4.0',
      revisionHistory: ['r'],
    } as any,
  }).sheet('A')
  sheet.declareSequenceVariants(['default', 'mobile'])
  return sheet
}

/** Accepts any object or array, as it is. */
const anyObject = () =>
  types.custom<any>('test/any', {
    default: {},
    sanitize: (json) =>
      typeof json === 'object' && json !== null ? json : undefined,
  })

const config = () => ({
  path: types.path({
    points: [
      [0, 0, 0],
      [1, 1, 1],
    ],
  }),
  data: anyObject(),
  list: anyObject(),
  nested: {x: 0, y: 0, data: anyObject()},
})

const points = (...ids: string[]) => ({
  type: 'path',
  points: ids.map((id, i) => ({id, pos: [i, 0, 0]})),
})

const under = {
  path: points('a', 'b', 'c'),
  data: {a: 1},
  list: [1, 2, 3],
  nested: {x: 1, y: 2, data: {a: 1}},
}
const over = {
  path: points('x', 'y'),
  data: {b: 2},
  list: [4],
  nested: {y: 3, data: {b: 2}},
}
const expected = {
  path: {points: [{id: 'x'}, {id: 'y'}]},
  data: {b: 2},
  list: [4],
  nested: {x: 1, y: 3, data: {b: 2}},
}

const expectOverOnUnder = (values: any) => {
  expect(values).toMatchObject(expected)
  // `toMatchObject()` lets extra keys through
  expect(values.path.points).toHaveLength(2)
  expect(values.data).toEqual({b: 2})
  expect(values.list).toEqual([4])
  expect(values.nested.data).toEqual({b: 2})
}

describe(`static values laid over one another`, () => {
  test(`a variant's path and custom values replace the default's whole`, () => {
    const {template} = privateAPI(
      createSheet({
        A: {
          staticOverrides: {byObject: {Box: under}},
          staticOverridesByVariant: {mobile: {byObject: {Box: over}}},
          variantObjectOverrides: {mobile: ['Box']},
        },
      }).object('Box', config()),
    )

    expectOverOnUnder(template.getStaticValues('mobile').getValue())
    expectOverOnUnder(template.getSavedValues('mobile').getValue())
    expectOverOnUnder(
      template.getStaticButNotSequencedOverrides('mobile').getValue(),
    )
    expect(template.getStaticValues('default').getValue()).toMatchObject({
      data: {a: 1},
      list: [1, 2, 3],
    })
  })

  test(`an object's own path and custom values replace the shared ones whole`, () => {
    const {template} = privateAPI(
      createSheet({
        $shared: {staticOverrides: {byObject: {Box: under}}},
        A: {staticOverrides: {byObject: {Box: over}}},
      }).object('Box', config(), {shared: true}),
    )

    expectOverOnUnder(template.getSavedValues('default').getValue())
    expectOverOnUnder(
      template.getStaticButNotSequencedOverrides('default').getValue(),
    )
  })

  itFull(
    `leaving out sequenced props does not change the static values`,
    () => {
      const {template} = privateAPI(
        createSheet({
          A: {
            staticOverrides: {byObject: {Box: {nested: {x: 1, y: 2}}}},
            sequencesById: {
              default: {
                type: 'PositionalSequence',
                subUnitsPerUnit: 30,
                length: 10,
                tracksByObject: {
                  Box: {
                    trackIdByPropPath: {
                      [encodePathToProp(['nested', 'x'])]: 't',
                    },
                    trackData: {
                      t: {type: 'BasicKeyframedTrack', keyframes: []},
                    },
                  },
                },
              },
            },
          },
        }).object('Box', config()),
      )

      expect(
        template.getStaticButNotSequencedOverrides('default').getValue(),
      ).toEqual({nested: {y: 2}})
      expect(template.getStaticValues('default').getValue()).toEqual({
        nested: {x: 1, y: 2},
      })
    },
  )
})
