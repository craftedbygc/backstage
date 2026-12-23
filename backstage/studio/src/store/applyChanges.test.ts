import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {applyChanges} from './applyChanges'

// `own` is the person's state, `shown` the one with the agent's edits, and
// `edited` the shown one after an edit by the person.

const withSheet = (sheet: object) =>
  ({
    coreByProject: {P: {sheetsById: {S: sheet}, revisionHistory: []}},
  }) as $IntentionalAny
const sheetOf = (s: $IntentionalAny) => s.coreByProject.P.sheetsById.S

const carry = (own: object, shown: object, edited: object) =>
  sheetOf(applyChanges(withSheet(shown), withSheet(edited), withSheet(own)))

describe('a sheet without static overrides', () => {
  // A hand-written or old state file can lack them; core reads such sheets.
  const sheet = {sequencesById: {default: {length: 5, tracksByObject: {}}}}

  test('takes an edit that adds none', () => {
    const {default: seq} = sheet.sequencesById
    const agent = {sequencesById: {default: {...seq, length: 6}}}
    const edited = {
      sequencesById: {default: {...seq, length: 6, subUnitsPerUnit: 60}},
    }
    expect(carry(sheet, agent, edited).sequencesById.default).toEqual({
      ...seq,
      subUnitsPerUnit: 60,
    })
  })

  test('takes its first one', () => {
    const {default: seq} = sheet.sequencesById
    const agent = {sequencesById: {default: {...seq, length: 6}}}
    const edited = {...agent, staticOverrides: {byObject: {Box: {x: 1}}}}
    expect(carry(sheet, agent, edited)).toEqual({
      ...sheet,
      staticOverrides: {byObject: {Box: {x: 1}}},
    })
  })
})

describe('lists of names', () => {
  const withBlocked = (paths: string[] | undefined) => ({
    staticOverrides: {byObject: {}},
    sequencesById: {
      alt: {
        length: 5,
        tracksByObject: {
          Box: {
            trackIdByPropPath: {},
            trackData: {},
            ...(paths && {unsequencedPropPaths: paths}),
          },
        },
      },
    },
  })
  const blocked = (own?: string[], shown?: string[], edited?: string[]) =>
    carry(withBlocked(own), withBlocked(shown), withBlocked(edited))
      .sequencesById.alt.tracksByObject.Box.unsequencedPropPaths

  test('only what the person added or removed is carried over', () => {
    expect(blocked(undefined, ['agent'], ['agent', 'mine'])).toEqual(['mine'])
    expect(blocked(['a'], ['a', 'agent'], ['agent'])).toEqual([])
    expect(blocked(['a', 'b'], ['a'], undefined)).toEqual(['b'])
    expect(blocked(['a', 'b'], ['a'], ['a', 'mine'])).toEqual([
      'a',
      'b',
      'mine',
    ])
  })
})

describe('GSAP clips that no prop path links to', () => {
  const clip = (start: number, duration = 1) => ({
    type: 'GsapClipTrack',
    gsapAnimationId: 'panel',
    start,
    duration,
  })
  const withClips = (clips: Record<string, unknown>) => ({
    sequencesById: {
      default: {
        length: 5,
        tracksByObject: {GSAP: {trackIdByPropPath: {}, trackData: clips}},
      },
    },
  })
  const clipsAfter = (own: object, shown: object, edited: object) =>
    carry(own, shown, edited).sequencesById.default.tracksByObject.GSAP
      .trackData

  test('what the person did to a clip is carried over, the rest kept', () => {
    const own = withClips({c1: clip(0), c2: clip(1), c3: clip(2)})
    const shown = withClips({c1: clip(0), c2: clip(1), c3: clip(2)})
    // Moved, resized, added and removed, while the person's own state has
    // moved another clip.
    const edited = withClips({
      c1: clip(4),
      c2: clip(1, 3),
      c4: clip(0),
    })
    const mine = withClips({c1: clip(0), c2: clip(1), c3: clip(2.5)})
    expect(clipsAfter(mine, shown, edited)).toEqual({
      c1: clip(4),
      c2: clip(1, 3),
      c4: clip(0),
    })
    expect(clipsAfter(own, shown, edited)).toEqual({
      c1: clip(4),
      c2: clip(1, 3),
      c4: clip(0),
    })
  })

  test('an animation clip merges field by field', () => {
    const anim = (extra: object) => ({
      type: 'SequenceClipTrack',
      source: {sheetId: 'Moves', objectKey: 'Orbit'},
      start: 0,
      duration: 1,
      ...extra,
    })
    expect(
      clipsAfter(
        withClips({c1: anim({start: 3})}),
        withClips({c1: anim({})}),
        withClips({c1: anim({mode: 'add'}), c2: anim({start: 1})}),
      ),
    ).toEqual({
      c1: anim({start: 3, mode: 'add'}),
      c2: anim({start: 1}),
    })
  })

  test('a clip the person did not touch is left alone', () => {
    const shown = withClips({c1: clip(0)})
    const edited = withClips({c1: clip(0), c2: clip(1)})
    const own = withClips({c1: clip(0.5)})
    expect(clipsAfter(own, shown, edited)).toEqual({
      c1: clip(0.5),
      c2: clip(1),
    })
  })
})

test('objects made in Studio are carried over one by one', () => {
  const withObjects = (...keys: string[]) => ({
    createdObjects: Object.fromEntries(
      keys.map((k) => [k, {factory: 'Sticker'}]),
    ),
  })
  // The agent added `Agent`; the person added `New` and deleted `Old`.
  expect(
    carry(
      withObjects('Old', 'Kept'),
      withObjects('Old', 'Kept', 'Agent'),
      withObjects('Kept', 'Agent', 'New'),
    ),
  ).toEqual(withObjects('Kept', 'New'))
})
