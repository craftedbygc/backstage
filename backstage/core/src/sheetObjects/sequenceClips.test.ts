/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import * as t from '@unseenco/backstage/propTypes'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {prism, val} from '@unseenco/backstage/dataverse'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

type Json = Record<string, $IntentionalAny>
type Keys = Array<[position: number, value: unknown]>

let n = 0
/** Linear keyframes, so that values are easy to read. */
const track = (keys: Keys, type?: 'hold') => ({
  type: 'BasicKeyframedTrack',
  keyframes: keys.map(([position, value]) => ({
    id: `k${n++}`,
    position,
    value,
    handles: [1, 1, 0, 0],
    connectedRight: true,
    ...(type && {type}),
  })),
})

/** The tracks of an object: keyframes by dotted prop path, and clips. */
const tracks = (keyframes: Record<string, Keys>, clips: Json[] = []): Json => {
  const out: Json = {trackIdByPropPath: {}, trackData: {}}
  for (const [path, keys] of Object.entries(keyframes)) {
    const id = `t${n++}`
    out.trackIdByPropPath[JSON.stringify(path.split('.'))] = id
    out.trackData[id] = track(keys)
  }
  clips.forEach((clip, i) => (out.trackData[`clip${i}`] = clip))
  return out
}

const clip = (extra: Json = {}): Json => ({
  type: 'SequenceClipTrack',
  source: {sheetId: 'Moves', objectKey: 'Orbit'},
  start: 2,
  duration: 4,
  ...extra,
})

const sequence = (tracksByObject: Json, length = 20): Json => ({
  type: 'PositionalSequence',
  length,
  subUnitsPerUnit: 60,
  tracksByObject,
})

const sheetState = (byVariant: Json, extra: Json = {}): Json => ({
  staticOverrides: {byObject: {}},
  sequencesById: byVariant,
  ...extra,
})

/** x goes from 10 to 50 in 4 seconds. */
const orbit = {x: [[0, 10] as [number, number], [4, 50] as [number, number]]}

const props = {
  x: 0,
  y: 0,
  color: t.rgba({r: 0, g: 0, b: 0, a: 1}),
  label: 'none',
  nested: {z: 0},
}

type Setup = {
  /** Clips on the camera. */
  clips?: Json[]
  /** Keyframes of the camera itself. */
  own?: Record<string, Keys>
  statics?: Json
  /** Keyframes of the source. */
  source?: Record<string, Keys>
  /** Anything else in the state, by sheet. */
  sheets?: Json
  config?: Json
  sheetOptions?: Json
}

async function setup({
  clips = [],
  own = {},
  statics = {},
  source = orbit,
  sheets = {},
  config = props,
  sheetOptions,
}: Setup) {
  const state = {
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {
      // Never created in code: clips read it from the state.
      Moves: sheetState({default: sequence({Orbit: tracks(source)})}),
      Scene: sheetState(
        {default: sequence({Camera: tracks(own, clips)})},
        {staticOverrides: {byObject: {Camera: statics}}},
      ),
      ...sheets,
    },
  } as $IntentionalAny as ProjectState_Historic
  const {projectPublic, studio} = await setupTestProject(state)
  const sheet = projectPublic.sheet('Scene', sheetOptions as $IntentionalAny)
  const camera = sheet.object('Camera', config as typeof props)
  // Hot, as it is when the page listens to it
  const values = prism(() => privateAPI(camera).getValues().getValue())
  const stop = values.onStale(() => {})
  const at = (position: number): Json => {
    sheet.sequence.position = position
    return values.getValue() as Json
  }
  const xAt = (...positions: number[]) =>
    positions.map((p) => Math.round(at(p).x * 1000) / 1000)
  return {project: projectPublic, sheet, camera, studio, at, xAt, stop, values}
}

describeFull('sequence clips', () => {
  test('time: start and duration in the target, holding before and after', async () => {
    const {xAt} = await setup({clips: [clip()]})
    // 1 → 4 seconds of source over 2 → 6 of the scene
    expect(xAt(0, 2, 3, 4, 6, 10)).toEqual([10, 10, 20, 30, 50, 50])
  })

  test('time: a longer clip is slower, and works both ways', async () => {
    const {xAt} = await setup({clips: [clip({duration: 8})]})
    expect(xAt(4, 6, 10, 6, 4)).toEqual([20, 30, 50, 30, 20])
  })

  test('clips stop playing a prop that a new instance makes static', async () => {
    const {project, xAt} = await setup({clips: [clip()]})
    expect(xAt(3)).toEqual([20])
    project.sheet('Scene', 'other').object('Camera', props, {static: ['x']})
    expect(xAt(3)).toEqual([0])
  })

  test('trim is in the units of the source', async () => {
    const {xAt} = await setup({
      clips: [clip({sourceStart: 1, sourceEnd: 3, duration: 1})],
    })
    expect(xAt(0, 2, 2.5, 3, 5)).toEqual([20, 20, 30, 40, 40])
  })

  test('page mode: a move in seconds plays on a timeline in percent', async () => {
    const {sheet} = await setup({
      clips: [clip({start: 25, duration: 50})],
      sheetOptions: {sequenceMode: 'page'},
      sheets: {},
    })
    const camera = privateAPI(sheet.object('Camera', props))
    const sequence = privateAPI(sheet).getSequence()
    expect(sequence.length).toBe(100)
    const x = (p: number) => {
      sequence.position = p
      return (camera.getValues().getValue() as Json).x
    }
    expect([0, 25, 50, 75, 100].map(x)).toEqual([10, 10, 30, 50, 50])
  })

  test('between clips the last value holds until the next one starts', async () => {
    const {xAt} = await setup({
      clips: [
        clip({start: 1, duration: 2}),
        clip({start: 6, duration: 2, sourceStart: 2}),
      ],
    })
    expect(xAt(0, 3, 5.9, 6, 8, 9)).toEqual([10, 50, 50, 30, 50, 50])
  })

  test('cycleDuration loops, and ends on the end state', async () => {
    const {xAt} = await setup({
      clips: [clip({start: 0, duration: 6, cycleDuration: 2})],
    })
    expect(xAt(0, 1, 2, 3, 4, 5, 6, 7)).toEqual([
      10, 30, 10, 30, 10, 30, 50, 50,
    ])
  })

  test('a loop cut off in the middle of a cycle holds what it showed last', async () => {
    const {xAt} = await setup({
      clips: [clip({start: 0, duration: 3, cycleDuration: 2})],
    })
    expect(xAt(2.5, 3, 9)).toEqual([20, 30, 30])
  })

  test('replace hides own keyframes while it plays, and only then', async () => {
    const {xAt} = await setup({
      own: {
        x: [
          [0, 100],
          [10, 200],
        ],
      },
      clips: [clip()],
    })
    expect(xAt(0, 1, 2, 4, 6, 8)).toEqual([100, 110, 10, 30, 50, 180])
  })

  test('a sequenced prop without keyframes counts as not animated', async () => {
    const {xAt} = await setup({own: {x: []}, clips: [clip()]})
    expect(xAt(0, 4, 8)).toEqual([10, 30, 50])
  })

  test('add builds on the static value, and keeps what it added', async () => {
    const {xAt} = await setup({
      statics: {x: 1000},
      clips: [clip({mode: 'add'})],
    })
    expect(xAt(0, 2, 4, 6, 10)).toEqual([1000, 1000, 1020, 1040, 1040])
  })

  test('add follows a static value that changes', async () => {
    const {xAt, studio, camera} = await setup({
      statics: {x: 1000},
      clips: [clip({mode: 'add'})],
    })
    expect(xAt(4)).toEqual([1020])
    // Before the clip, where it adds nothing to take off the value set.
    expect(xAt(0)).toEqual([1000])
    studio.transaction(({set}) => set(camera.props.x, 0))
    expect(xAt(4, 6)).toEqual([20, 40])
  })

  test('add counts from the start of the trim', async () => {
    const {xAt} = await setup({
      clips: [clip({mode: 'add', sourceStart: 2, duration: 2})],
    })
    expect(xAt(2, 3, 4)).toEqual([0, 10, 20])
  })

  test('add builds on own keyframes', async () => {
    const {xAt} = await setup({
      own: {
        x: [
          [0, 100],
          [10, 200],
        ],
      },
      clips: [clip({mode: 'add'})],
    })
    expect(xAt(1, 4, 6, 8)).toEqual([110, 160, 200, 220])
  })

  test('add is for numbers only', async () => {
    const {at} = await setup({
      source: {
        ...orbit,
        color: [[0, {r: 1, g: 1, b: 1, a: 1}]],
        label: [[0, 'source']],
      },
      statics: {label: 'mine'},
      clips: [clip({mode: 'add'})],
    })
    expect(at(6)).toMatchObject({
      x: 40,
      label: 'mine',
      color: {r: 0, g: 0, b: 0, a: 1},
    })
  })

  test('overlapping replace clips: the one that started last is on top', async () => {
    const slow = {sheetId: 'Moves', objectKey: 'Slow'}
    const {xAt} = await setup({
      sheets: {
        Moves: sheetState({
          default: sequence({
            Orbit: tracks(orbit),
            Slow: tracks({
              x: [
                [0, 1000],
                [1, 2000],
              ],
            }),
          }),
        }),
      },
      // Saved in the other order, which doesn't matter
      clips: [
        clip({start: 4, duration: 2, source: slow}),
        clip({start: 0, duration: 8}),
      ],
    })
    // The long one shows again when the short one ends, and holds at the end
    expect(xAt(2, 4, 5, 6, 7, 9)).toEqual([20, 1000, 1500, 2000, 45, 50])
  })

  test('add clips sum, on top of a replace clip', async () => {
    const {xAt} = await setup({
      clips: [
        clip({start: 0, duration: 4}),
        clip({start: 0, duration: 4, mode: 'add'}),
        clip({start: 2, duration: 4, mode: 'add'}),
      ],
    })
    expect(xAt(0, 2, 4, 6)).toEqual([10, 50, 110, 130])
  })

  test('a replace clip starts afresh after an add clip that has ended', async () => {
    const {xAt} = await setup({
      statics: {x: 1000},
      clips: [
        clip({start: 0, duration: 2, mode: 'add'}),
        clip({start: 4, duration: 4}),
      ],
    })
    expect(xAt(4, 8)).toEqual([10, 50])
  })

  test('props match by path, through the config of the target', async () => {
    const {at} = await setup({
      source: {
        ...orbit,
        'nested.z': [
          [0, 1],
          [4, 5],
        ],
        color: [[0, {r: 1, g: 0, b: 0, a: 1}]],
        // Not on the camera, and a string there
        gone: [[0, 1]],
        label: [[0, 7]],
      },
      clips: [clip()],
    })
    expect(at(4)).toMatchObject({
      x: 30,
      y: 0,
      nested: {z: 3},
      color: {r: 1, g: 0, b: 0, a: 1},
      label: 'none',
    })
    expect(at(4)).not.toHaveProperty('gone')
  })

  test('props that can not be animated are left alone', async () => {
    const {project} = await setup({
      source: {
        ...orbit,
        y: [
          [0, 10],
          [4, 50],
        ],
      },
      sheets: {
        Other: sheetState({
          default: sequence({Camera: tracks({}, [clip()])}),
        }),
      },
    })
    const sheet = project.sheet('Other')
    const camera = sheet.object('Camera', props, {static: ['y']})
    sheet.sequence.position = 6
    expect(camera.value).toMatchObject({x: 50, y: 0})
  })

  test('clips never nest: only the keyframes of the source are read', async () => {
    const {xAt, at} = await setup({
      sheets: {
        Moves: sheetState({
          default: sequence({
            Orbit: tracks(orbit, [
              clip({source: {sheetId: 'Scene', objectKey: 'Camera'}}),
              clip({
                source: {sheetId: 'Moves', objectKey: 'Y'},
                start: 0,
                duration: 1,
              }),
            ]),
            Y: tracks({
              y: [
                [0, 1],
                [1, 2],
              ],
            }),
          }),
        }),
      },
      clips: [clip()],
    })
    expect(xAt(4)).toEqual([30])
    expect(at(4).y).toBe(0)
  })

  test('an object can play its own keyframes again', async () => {
    const {xAt} = await setup({
      own: orbit,
      clips: [
        clip({
          source: {sheetId: 'Scene', objectKey: 'Camera'},
          start: 6,
          duration: 2,
        }),
      ],
    })
    expect(xAt(0, 4, 6, 7, 8)).toEqual([10, 50, 10, 30, 50])
  })

  test.each([
    ['sheet', {sheetId: 'Nope', objectKey: 'Orbit'}],
    ['object', {sheetId: 'Moves', objectKey: 'Nope'}],
  ])('a missing source %s does nothing', async (_what, source) => {
    const {xAt} = await setup({
      statics: {x: 7},
      clips: [clip({source}), clip({source, mode: 'add'})],
    })
    expect(xAt(0, 4, 10)).toEqual([7, 7, 7])
  })

  test('a source variant that is missing plays the default one', async () => {
    const {xAt} = await setup({
      clips: [
        clip({
          source: {sheetId: 'Moves', objectKey: 'Orbit', variant: 'mobile'},
        }),
      ],
    })
    expect(xAt(4)).toEqual([30])
  })

  test('a source is read in its variant, over the default one', async () => {
    const {at} = await setup({
      sheets: {
        Moves: sheetState({
          default: sequence({Orbit: tracks({...orbit, y: [[0, 3]]})}),
          mobile: sequence({
            Orbit: tracks({
              x: [
                [0, 0],
                [4, 4],
              ],
            }),
          }),
        }),
      },
      clips: [
        clip({
          source: {sheetId: 'Moves', objectKey: 'Orbit', variant: 'mobile'},
        }),
      ],
    })
    expect(at(4)).toMatchObject({x: 2, y: 3})
  })

  test('a variant has the clips of the default one until it is overridden', async () => {
    const mobile = (extra: Json) => ({
      Scene: sheetState(
        {
          default: sequence({Camera: tracks({}, [clip()])}),
          ...extra.sequences,
        },
        {variantObjectOverrides: extra.overrides},
      ),
    })
    const xOnMobile = async (extra: Json) => {
      const {sheet, xAt} = await setup({sheets: mobile(extra)})
      sheet.declareSequenceVariants(['default', 'mobile'])
      sheet.setActiveSequenceVariant('mobile')
      return xAt(4)[0]
    }
    expect(await xOnMobile({})).toBe(30)
    // Overridden, with its own copy moved
    expect(
      await xOnMobile({
        overrides: {mobile: ['Camera']},
        sequences: {
          mobile: sequence({Camera: tracks({}, [clip({start: 3})])}),
        },
      }),
    ).toBe(20)
    // Overridden, with its copy deleted
    expect(
      await xOnMobile({
        overrides: {mobile: ['Camera']},
        sequences: {mobile: sequence({Camera: tracks({})})},
      }),
    ).toBe(0)
  })

  test('editing the source updates the clip; deleting it stops the clip', async () => {
    const {xAt, studio, project, values} = await setup({
      statics: {x: 7},
      clips: [clip()],
    })
    expect(xAt(4)).toEqual([30])
    const source = project.sheet('Moves').object('Orbit', props)
    const edit = (fn: (editors: $IntentionalAny) => void) =>
      (studio as $IntentionalAny).transaction((api: $IntentionalAny) =>
        fn(
          api.stateEditors.coreByProject.historic.sheetsById as $IntentionalAny,
        ),
      )
    edit((editors) =>
      editors.sequence.setKeyframeAtPosition({
        ...privateAPI(source).address,
        trackId: Object.values(
          (
            val(
              privateAPI(project).pointers.historic.sheetsById[
                'Moves' as $IntentionalAny
              ],
            ) as $IntentionalAny
          ).sequencesById.default.tracksByObject.Orbit.trackIdByPropPath,
        )[0],
        position: 4,
        value: 90,
        snappingFunction: (p: number) => p,
      }),
    )
    expect(values.getValue().x).toBe(50)
    edit((editors) => editors.forgetObject(privateAPI(source).address))
    expect(values.getValue().x).toBe(7)
  })

  test('nothing changes identity when the values do not', async () => {
    const {at, sheet} = await setup({
      source: {color: [[0, {r: 1, g: 0, b: 0, a: 1}]], ...orbit},
      clips: [clip()],
    })
    const held = at(8)
    expect(at(9)).toBe(held)
    const playing = at(3)
    expect(at(4).color).toBe(playing.color)
    expect(at(4).nested).toBe(playing.nested)
    expect(sheet.sequence.position).toBe(4)
  })
})

describeFull('clips that move along a path', () => {
  const vector = {x: 0, y: 0, z: 0}
  const cameraProps = {
    fov: 50,
    transform: {position: vector, rotation: vector},
  }
  /** Straight ahead (-z), at an even speed. */
  const straight = {
    points: [
      [0, 0, 0],
      [0, 0, -10],
    ] as Array<[number, number, number]>,
    easeIn: 0,
    easeOut: 0,
    look: [{after: 0, k: 0, to: 'ahead' as const}],
  }
  const flight = (extra: Json = {}, source: Json = {}) =>
    clip({
      source: {
        sheetId: 'Scene',
        objectKey: 'Camera path',
        pathProp: '["path"]',
        ...source,
      },
      ...extra,
    })
  const near = (value: unknown) =>
    JSON.parse(
      JSON.stringify(value, (_, v) =>
        typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : v,
      ),
    )

  test('sets position and rotation, from the default in the code', async () => {
    const {at, sheet} = await setup({config: cameraProps, clips: [flight()]})
    // Not there yet
    expect(at(4).transform.position.z).toBe(0)
    sheet.object('Camera path', {path: t.path(straight)})
    expect(near(at(4).transform)).toEqual({
      position: {x: 0, y: 0, z: -5},
      rotation: vector,
    })
    expect(near(at(9).transform.position.z)).toBe(-10)
    expect(near(at(3).transform.position.z)).toBe(-2.5)
  })

  test('something that is no camera faces along it with +z', async () => {
    const {at, sheet} = await setup({
      config: {transform: cameraProps.transform},
      clips: [flight()],
    })
    sheet.object('Camera path', {path: t.path(straight)})
    expect(Math.abs(near(at(4).transform.rotation.y))).toBe(3.142)
  })

  test('add moves by what the path moves, and leaves the rotation', async () => {
    const {at, sheet} = await setup({
      config: cameraProps,
      statics: {transform: {position: {z: 5}, rotation: {x: 1}}},
      clips: [flight({mode: 'add', sourceStart: 0.5})],
    })
    sheet.object('Camera path', {path: t.path(straight)})
    expect(near(at(6).transform)).toEqual({
      position: {x: 0, y: 0, z: 0},
      rotation: {x: 1, y: 0, z: 0},
    })
  })

  test('plays an edited path, and the saved one of an object that is not there', async () => {
    const saved = t.path({
      ...straight,
      points: [
        [0, 0, 0],
        [0, 0, -100],
      ],
    }).default
    const {at, sheet} = await setup({
      config: cameraProps,
      clips: [flight({}, {sheetId: 'Paths'})],
      sheets: {
        Paths: sheetState(
          {},
          {staticOverrides: {byObject: {'Camera path': {path: saved}}}},
        ),
      },
    })
    expect(near(at(4).transform.position.z)).toBe(-50)
    expect(sheet).toBeDefined()
  })

  test('looks at an object that moves, even one that looks back', async () => {
    const moving = {transform: cameraProps.transform}
    const lookAt = (key: string) => ({
      ...straight,
      look: [{after: 0, k: 0, to: {type: 'object' as const, key}}],
    })
    const {at, sheet} = await setup({
      config: cameraProps,
      clips: [flight()],
      sheets: {
        Scene: sheetState({
          default: sequence({
            Camera: tracks({}, [flight()]),
            Box: tracks({}, [flight({}, {objectKey: 'Box path'})]),
          }),
        }),
      },
    })
    sheet.object('Camera path', {path: t.path(lookAt('Box'))})
    sheet.object('Box path', {
      path: t.path({
        ...lookAt('Camera'),
        points: [
          [0, 0, -5],
          [10, 0, -5],
        ],
      }),
    })
    sheet.object('Box', moving)
    // Halfway the camera is at (0, 0, -5) and the box at (5, 0, -5): to the right
    expect(near(at(4).transform.rotation.y)).toBe(-1.571)
    expect(near(at(2).transform.rotation.y)).toBe(0)
  })
})
