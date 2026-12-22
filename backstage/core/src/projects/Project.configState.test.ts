/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import * as t from '@unseenco/backstage/propTypes'
import globals from '@unseenco/backstage-shared/globals'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {cloneDeep} from 'lodash-es'

function deepFreeze<V>(value: V): V {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const track = (value: number) => ({
  type: 'BasicKeyframedTrack',
  keyframes: [
    {
      id: 'k' + value,
      position: 0,
      value,
      connectedRight: true,
      handles: [0.5, 1, 0.5, 0],
      type: 'bezier',
    },
  ],
})

const createState = (): $IntentionalAny => {
  const sequence = {
    type: 'PositionalSequence',
    subUnitsPerUnit: 30,
    length: 10,
    tracksByObject: {
      obj: {
        trackIdByPropPath: {
          [encodePathToProp(['moved'])]: 'moved',
          [encodePathToProp(['fixed'])]: 'fixed',
          [encodePathToProp(['session'])]: 'session',
        },
        trackData: {moved: track(1), fixed: track(2), session: track(3)},
      },
    },
  }
  const byObject = {
    obj: {plain: 5, session: 6, unsaved: {type: 'image', id: 'x'}, removed: 8},
    other: {plain: 9},
  }
  return {
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: ['rev'],
    sheetsById: {
      sheet: {
        staticOverrides: {byObject},
        staticOverridesByVariant: {mobile: {byObject: cloneDeep(byObject)}},
        sequence,
        sequencesById: {default: cloneDeep(sequence)},
      },
    },
  }
}

// core-lite has no sequences, which these tests read values from
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

describeFull('config.state without Studio', () => {
  test('is not mutated when props are stripped from it', async () => {
    // Writing to a frozen object throws, so this also covers states that are frozen by the user
    const state = deepFreeze(createState())
    const project = getProject('Config state is not mutated', {state})
    await project.ready
    const sheet = project.sheet('sheet')

    const config = {
      plain: 0,
      moved: 0,
      fixed: 0,
      session: 0,
      unsaved: t.image('', {persist: false}),
      removed: 0,
    }
    const obj = sheet.object('obj', config, {
      transient: ['session'],
      static: ['fixed'],
    })
    expect(obj.value).toMatchObject({
      plain: 5,
      moved: 1,
      fixed: 0,
      session: 0,
      unsaved: {id: ''},
      removed: 8,
    })

    const {removed: _, ...withoutRemoved} = config
    obj.reconfigure(withoutRemoved)
    expect(obj.value.plain).toBe(5)

    expect(sheet.object('other', {plain: 0}).value.plain).toBe(9)
    expect(state).toEqual(createState())
  })
})
