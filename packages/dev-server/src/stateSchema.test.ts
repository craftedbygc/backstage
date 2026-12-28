import type {__UNSTABLE_Project_OnDiskState as OnDiskState} from '@unseenco/backstage'
import backstageGlobals from '@unseenco/backstage-shared/globals'
import {projectStateSchema} from './stateSchema'
import {
  SUPPORTED_DEFINITION_VERSIONS,
  formatStateProblems,
  validateProjectState,
} from './validateState'

/** Value type of a `StrictRecord` (branded keys, optional values). */
type ValueOf<T> = NonNullable<T[keyof T]>
type Sheet = ValueOf<OnDiskState['sheetsById']>
type Sequence = ValueOf<NonNullable<Sheet['sequencesById']>>
type ObjectTracks = ValueOf<Sequence['tracksByObject']>
type Track = ValueOf<ObjectTracks['trackData']>
type BasicTrack = Extract<Track, {type: 'BasicKeyframedTrack'}>
type GsapTrack = Extract<Track, {type: 'GsapClipTrack'}>
type ClipTrack = Extract<Track, {type: 'SequenceClipTrack'}>
type Keyframe = BasicTrack['keyframes'][number]
type GsapChild = NonNullable<GsapTrack['timelineChildren']>[number]
type Baseline = NonNullable<GsapTrack['baselineTiming']>

/** `Required<Record<keyof T, true>>`: the compiler flags a missing or extra key. */
type Keys<T> = {[K in keyof Required<T>]: true}

type S = {
  properties?: Record<string, S>
  additionalProperties?: S | boolean
  oneOf?: S[]
}
const props = (schema: S) => Object.keys(schema.properties ?? {}).sort()
const child = (schema: S, key: string) => schema.properties![key]
const values = (schema: S) => schema.additionalProperties as S
const keys = (record: object) => Object.keys(record).sort()
/** Excess-property and completeness checks happen at the call site. */
const keysOf = <T>(record: Keys<T>) => record

const root = projectStateSchema as S
const sheet = values(child(root, 'sheetsById'))
const sequence = values(child(sheet, 'sequencesById'))
const objectTracks = values(child(sequence, 'tracksByObject'))
const [basicTrack, gsapTrack, clipTrack] = values(
  child(objectTracks, 'trackData'),
).oneOf!
const keyframe = child(basicTrack, 'keyframes') as {items: S}

describe('projectStateSchema', () => {
  // `$schema` (not in the type) lets a state file point editors at the schema.
  test('property lists match the state types', () => {
    const expected: Array<[S, object]> = [
      [
        root,
        keysOf<OnDiskState & {$schema: string}>({
          sheetsById: true,
          revisionHistory: true,
          definitionVersion: true,
          $schema: true,
        }),
      ],
      [
        sheet,
        keysOf<Sheet>({
          staticOverrides: true,
          staticOverridesByVariant: true,
          sequence: true,
          sequencesById: true,
          variantObjectOverrides: true,
          createdObjects: true,
        }),
      ],
      [
        values(child(sheet, 'createdObjects')),
        keysOf<ValueOf<NonNullable<Sheet['createdObjects']>>>({factory: true}),
      ],
      [
        child(sheet, 'staticOverrides'),
        keysOf<Sheet['staticOverrides']>({byObject: true}),
      ],
      [
        sequence,
        keysOf<Sequence>({
          type: true,
          length: true,
          subUnitsPerUnit: true,
          tracksByObject: true,
        }),
      ],
      [
        objectTracks,
        keysOf<ObjectTracks>({
          trackIdByPropPath: true,
          unsequencedPropPaths: true,
          trackData: true,
        }),
      ],
      [
        basicTrack,
        keysOf<BasicTrack>({type: true, __debugName: true, keyframes: true}),
      ],
      [
        gsapTrack,
        keysOf<GsapTrack>({
          type: true,
          __debugName: true,
          gsapAnimationId: true,
          library: true,
          start: true,
          duration: true,
          timelineChildren: true,
          timelineSpan: true,
          cycleDuration: true,
          ease: true,
          baselineTiming: true,
        }),
      ],
      [
        clipTrack,
        keysOf<ClipTrack>({
          type: true,
          __debugName: true,
          source: true,
          start: true,
          duration: true,
          sourceStart: true,
          sourceEnd: true,
          cycleDuration: true,
          mode: true,
        }),
      ],
      [
        child(clipTrack, 'source'),
        keysOf<ClipTrack['source']>({
          sheetId: true,
          objectKey: true,
          variant: true,
          pathProp: true,
        }),
      ],
      [
        keyframe.items,
        keysOf<Keyframe>({
          id: true,
          value: true,
          position: true,
          handles: true,
          connectedRight: true,
          type: true,
          ease: true,
          tweenLabel: true,
        }),
      ],
      [
        (child(gsapTrack, 'timelineChildren') as {items: S}).items,
        keysOf<GsapChild>({
          childId: true,
          label: true,
          localStart: true,
          localDuration: true,
        }),
      ],
      [
        child(gsapTrack, 'baselineTiming'),
        keysOf<Baseline>({
          duration: true,
          timelineSpan: true,
          timelineChildren: true,
          cycleDuration: true,
        }),
      ],
    ]
    for (const [schema, record] of expected)
      expect(props(schema)).toEqual(keys(record))
  })

  test('supports the definition version the runtime writes', () => {
    expect(SUPPORTED_DEFINITION_VERSIONS).toContain(
      backstageGlobals.currentProjectStateDefinitionVersion,
    )
  })
})

const validState = () => ({
  sheetsById: {
    Main: {
      staticOverrides: {
        byObject: {Box: {x: 10, color: {r: 1, g: 0, b: 0, a: 1}}},
      },
      sequencesById: {
        default: {
          type: 'PositionalSequence',
          length: 2,
          subUnitsPerUnit: 30,
          tracksByObject: {
            Box: {
              trackIdByPropPath: {'["y"]': 'track1'},
              trackData: {
                track1: {
                  type: 'BasicKeyframedTrack',
                  keyframes: [
                    {
                      id: 'k1',
                      value: 0,
                      position: 0,
                      handles: [0.5, 1, 0.5, 0],
                      connectedRight: true,
                    },
                    {
                      id: 'k2',
                      value: 100,
                      position: 1,
                      handles: [0.5, 1, 0.5, 0],
                      connectedRight: true,
                      type: 'hold',
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
  },
  revisionHistory: ['abc123'],
  definitionVersion: '0.4.0',
})

describe('validateProjectState', () => {
  test('accepts a valid state', () => {
    expect(validateProjectState(validState())).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    })
  })

  test('checks the list of objects made in Studio', () => {
    const state: any = validState()
    const sheet = state.sheetsById.Main
    sheet.createdObjects = {'Sticker / Star': {factory: 'Sticker'}}
    expect(validateProjectState(state)).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    })
    sheet.createdObjects = {'Sticker / Star': {}}
    expect(formatStateProblems(validateProjectState(state).errors)).toBe(
      '/sheetsById/Main/createdObjects/Sticker ~1 Star: is missing required property "factory"',
    )
  })

  test('accepts the legacy single sequence and gsap clip tracks', () => {
    const state: any = validState()
    const sheet = state.sheetsById.Main
    sheet.sequence = sheet.sequencesById.default
    delete sheet.sequencesById
    sheet.sequence.tracksByObject.Box.trackIdByPropPath['["tl"]'] = 'clip'
    sheet.sequence.tracksByObject.Box.trackData.clip = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'intro',
      start: 0,
      duration: 1.5,
      timelineChildren: [
        {childId: 'a', label: 'A', localStart: 0, localDuration: 1},
      ],
      ease: [0.42, 0, 1, 1],
      cycleDuration: 0.5,
      baselineTiming: {duration: 0.5, cycleDuration: 0.5},
    }
    expect(validateProjectState(state).errors).toEqual([])

    sheet.sequence.tracksByObject.Box.trackData.clip.ease = [0.6, -0.28, 1, 1.5]
    expect(formatStateProblems(validateProjectState(state).errors)).toBe(
      [
        '/sheetsById/Main/sequence/tracksByObject/Box/trackData/clip/ease/1: must be ≥ 0',
        '/sheetsById/Main/sequence/tracksByObject/Box/trackData/clip/ease/3: must be ≤ 1',
      ].join('\n'),
    )
  })

  test('a gsap clip that no prop path links to is not a warning', () => {
    const state: any = validState()
    const tracks =
      state.sheetsById.Main.sequencesById.default.tracksByObject.Box
    tracks.trackData.clip = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'intro',
      start: 0,
      duration: 1.5,
    }
    tracks.trackData.orphan = {type: 'BasicKeyframedTrack', keyframes: []}
    const result = validateProjectState(state)
    expect(result.errors).toEqual([])
    expect(result.warnings.map((w) => w.path)).toEqual([
      '/sheetsById/Main/sequencesById/default/tracksByObject/Box/trackData/orphan',
    ])
  })

  test('animation clips, whose source may be missing', () => {
    const state: any = validState()
    const {trackData} =
      state.sheetsById.Main.sequencesById.default.tracksByObject.Box
    trackData.clip = {
      type: 'SequenceClipTrack',
      source: {sheetId: 'Moves', objectKey: 'Orbit'},
      start: 0,
      duration: 1.5,
    }
    trackData.full = {
      ...trackData.clip,
      source: {sheetId: 'Moves', objectKey: 'Orbit', variant: 'mobile'},
      sourceStart: 1,
      sourceEnd: 3,
      cycleDuration: 0.5,
      mode: 'add',
    }
    expect(validateProjectState(state)).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    })

    trackData.clip.duration = 0
    delete trackData.clip.source.objectKey
    trackData.full.mode = 'multiply'
    const at =
      '/sheetsById/Main/sequencesById/default/tracksByObject/Box/trackData'
    expect(
      formatStateProblems(validateProjectState(state).errors).split('\n'),
    ).toEqual([
      `${at}/clip/source: is missing required property "objectKey"`,
      `${at}/clip/duration: must be > 0`,
      `${at}/full/mode: must be one of "replace", "add"`,
    ])
  })

  test('reports schema errors with JSON pointers', () => {
    const state: any = validState()
    const sequence = state.sheetsById.Main.sequencesById.default
    sequence.length = 'long'
    sequence.tracksByObject.Box.trackData.track1.keyframes[0].handles = [0, 0]
    sequence.tracksByObject.Box.trackData.track1.keyframes[1].type = 'linear'
    delete state.revisionHistory
    const result = validateProjectState(state)
    expect(result.ok).toBe(false)
    expect(formatStateProblems(result.errors).split('\n')).toEqual([
      '/: is missing required property "revisionHistory"',
      '/sheetsById/Main/sequencesById/default/length: must be a number, got string',
      '/sheetsById/Main/sequencesById/default/tracksByObject/Box/trackData/track1/keyframes/0/handles: must have at least 4 item(s)',
      '/sheetsById/Main/sequencesById/default/tracksByObject/Box/trackData/track1/keyframes/1/type: must be one of "bezier", "hold"',
    ])
  })

  test('checks the settings of springs and bounces', () => {
    const problems = (ease: unknown) => {
      const state: any = validState()
      state.sheetsById.Main.sequencesById.default.tracksByObject.Box.trackData.track1.keyframes[0].ease =
        ease
      const {errors, warnings} = validateProjectState(state)
      return [...errors, ...warnings].map((p) =>
        `${p.path}: ${p.message}`.replace(/^.*keyframes\/0\//, ''),
      )
    }
    expect(problems({type: 'spring', bounce: 0.5})).toEqual([])
    expect(problems({type: 'bounce', count: 3, height: 0.25})).toEqual([])
    expect(problems({type: 'spring', bounce: 1})).toEqual([
      'ease/bounce: must be ≤ 0.95',
    ])
    expect(problems({type: 'bounce', count: 1.5, height: 0})).toEqual([
      'ease/count: must be an integer, got number',
      'ease/height: must be > 0',
    ])
    expect(problems({type: 'wobble'})).toEqual([
      'ease/type: type must be one of "spring", "bounce"',
    ])
  })

  test('requires at least one revision (Studio adds one on every save)', () => {
    const state: any = validState()
    state.revisionHistory = []
    expect(validateProjectState(state).errors).toEqual([
      expect.objectContaining({
        path: '/revisionHistory',
        message: 'must have at least 1 item(s)',
      }),
    ])
  })

  test('rejects a non-object and an unknown track type', () => {
    expect(validateProjectState([]).errors[0]).toMatchObject({
      path: '/',
      message: 'must be an object, got array',
    })
    const state: any = validState()
    state.sheetsById.Main.sequencesById.default.tracksByObject.Box.trackData.track1.type =
      'Nope'
    expect(validateProjectState(state).errors).toEqual([
      expect.objectContaining({
        path: '/sheetsById/Main/sequencesById/default/tracksByObject/Box/trackData/track1/type',
        message:
          'type must be one of "BasicKeyframedTrack", "GsapClipTrack", "SequenceClipTrack"',
      }),
    ])
  })

  test('checks wiring, keyframe ids, handles and the version', () => {
    const state: any = validState()
    const tracks =
      state.sheetsById.Main.sequencesById.default.tracksByObject.Box
    tracks.trackIdByPropPath['["z"]'] = 'missing'
    tracks.trackData.orphan = {type: 'BasicKeyframedTrack', keyframes: []}
    tracks.trackData.track1.keyframes[1].id = 'k1'
    tracks.trackData.track1.keyframes[1].handles[2] = 1.5
    state.definitionVersion = '9.9.9'
    const result = validateProjectState(state)
    const at = '/sheetsById/Main/sequencesById/default/tracksByObject/Box'
    expect(result.errors.map((e) => e.path)).toEqual([
      '/definitionVersion',
      `${at}/trackIdByPropPath/["z"]`,
      `${at}/trackData/track1/keyframes/1/id`,
      `${at}/trackData/track1/keyframes/1/handles/2`,
    ])
    expect(result.warnings.map((w) => w.path)).toEqual([
      `${at}/trackData/orphan`,
    ])
  })

  test('unknown properties are warnings, and pointers are escaped', () => {
    const state: any = validState()
    state.extra = 1
    state.sheetsById['a/b~c'] = {
      staticOverrides: {byObject: {}},
      futureField: true,
    }
    const result = validateProjectState(state)
    expect(result.ok).toBe(true)
    expect(result.warnings.map((w) => w.path)).toEqual([
      '/sheetsById/a~1b~0c/futureField',
      '/extra',
    ])
  })
})
