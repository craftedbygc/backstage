/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import {getCoreTicker} from './coreTicker'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {controls, describeProps} from './controls'

const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

let n = 0

const props = {
  size: types.number(1, {range: [0, 2], nudgeMultiplier: 0.1}),
  color: types.rgba({r: 1, g: 0, b: 0, a: 0.5}, {label: 'Tint'}),
  shape: types.stringLiteral('ball', {ball: 'Ball', cube: 'Cube'}),
  spin: true,
  title: 'Orb',
  position: {x: 0, y: 0},
}

async function setup(sheetState: object = {}, sheetId = 'Hero') {
  const project = getProject(`Controls ${n++}`, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      sheetsById: {
        [sheetId]: {staticOverrides: {byObject: {}}, ...sheetState},
      },
      revisionHistory: [],
    } as $IntentionalAny,
  })
  await project.ready
  const sheet = project.sheet(sheetId)
  return {project, sheet, orb: sheet.object('Orb', props)}
}

const keyframedSize = {
  sequencesById: {
    default: {
      type: 'PositionalSequence',
      length: 10,
      subUnitsPerUnit: 60,
      tracksByObject: {
        Orb: {
          trackIdByPropPath: {'["size"]': 'a'},
          trackData: {
            a: {
              type: 'BasicKeyframedTrack',
              keyframes: [0, 10].map((position) => ({
                id: `k${position}`,
                position,
                value: position / 10,
                handles: [1, 1, 0, 0],
                connectedRight: true,
              })),
            },
          },
        },
      },
    },
  },
}

describe('describeProps()', () => {
  test('says what a control needs', async () => {
    const {orb} = await setup({
      staticOverrides: {byObject: {Orb: {position: {x: 4}}}},
    })
    expect(describeProps(orb.props.size)).toEqual([
      {
        name: 'size',
        path: ['size'],
        label: 'size',
        object: 'Orb',
        sheet: 'Hero',
        type: 'number',
        default: 1,
        range: [0, 2],
        step: 0.1,
        precision: 3,
        isSequenced: false,
        isOverridden: false,
      },
    ])
    expect(describeProps(orb.props.color)).toMatchObject([
      {name: 'color', label: 'Tint', type: 'rgba'},
    ])
    expect(describeProps(orb.props.shape)).toMatchObject([
      {
        options: [
          {value: 'ball', label: 'Ball'},
          {value: 'cube', label: 'Cube'},
        ],
        as: 'menu',
      },
    ])
    expect(describeProps(orb.props.position)).toMatchObject([
      {path: ['position', 'x'], group: 'position', isOverridden: true},
      {path: ['position', 'y'], group: 'position', isOverridden: false},
    ])
    expect(describeProps(orb.props).map((prop) => prop.type)).toEqual([
      'number',
      'rgba',
      'stringLiteral',
      'boolean',
      'string',
      'number',
      'number',
    ])
  })

  test('has the headings and order that Studio shows', async () => {
    const {sheet} = await setup()
    const car = sheet.object('Car', {
      body: types.compound(
        {coat: 1, wheels: types.compound({size: 1}, {label: 'Wheels'}), age: 1},
        {groups: [{label: 'Look', props: ['wheels', 'coat']}]},
      ),
    })
    expect(
      describeProps(car.props).map(({name, group}) => [name, group]),
    ).toEqual([
      ['age', 'body'],
      ['size', 'body / Look / Wheels'],
      ['coat', 'body / Look'],
    ])
  })

  test('steps in radians for a prop shown in degrees', async () => {
    const {sheet} = await setup()
    const dial = sheet.object('Dial', {
      turn: types.number(0, {display: 'degrees', precision: 0}),
    })
    const [{step, display}] = describeProps(dial.props.turn)
    expect(display).toBe('degrees')
    expect(step).toBeCloseTo(Math.PI / 180)
  })

  testFull('says what is sequenced', async () => {
    const {orb} = await setup(keyframedSize)
    expect(describeProps(orb.props).map((prop) => prop.isSequenced)).toEqual([
      true,
      ...Array(6).fill(false),
    ])
  })

  testFull(
    'counts a clip that moves the object, before it starts too',
    async () => {
      for (const mode of ['replace', 'add']) {
        const {orb, project} = await setup({
          sequencesById: {
            default: {
              ...keyframedSize.sequencesById.default,
              tracksByObject: {
                Source: keyframedSize.sequencesById.default.tracksByObject.Orb,
                Orb: {
                  trackIdByPropPath: {},
                  trackData: {
                    clip: {
                      type: 'SequenceClipTrack',
                      source: {sheetId: 'Hero', objectKey: 'Source'},
                      start: 2,
                      duration: 4,
                      mode,
                    },
                  },
                },
              },
            },
          },
        })
        project.sheet('Hero').object('Source', {size: 1})
        const [size, color] = describeProps(orb.props)
        expect([mode, size.isSequenced, color.isSequenced]).toEqual([
          mode,
          true,
          false,
        ])
      }
    },
  )

  test('refuses what is not a prop', async () => {
    const {orb} = await setup()
    expect(() => describeProps(orb as $IntentionalAny)).toThrow(/orb\.props/)
    expect(() => describeProps((orb.props as $IntentionalAny).sise)).toThrow(
      '"Orb" has no prop "sise"',
    )
  })
})

describe('controls()', () => {
  test('sets props on top of the saved values', async () => {
    const {orb} = await setup({
      staticOverrides: {byObject: {Orb: {size: 0.5}}},
    })
    const panel = controls([orb.props.size, orb.props.position])
    const [size] = panel.fields
    expect([size.value, size.isSet]).toEqual([0.5, false])

    panel.set(orb.props.size, 1.4)
    panel.set(orb.props.position, {y: 3})
    expect(orb.value).toMatchObject({size: 1.4, position: {x: 0, y: 3}})
    expect([size.value, size.isSet]).toEqual([1.4, true])

    panel.reset(orb.props.position)
    expect(orb.value).toMatchObject({size: 1.4, position: {x: 0, y: 0}})
    panel.reset()
    expect(orb.value.size).toBe(0.5)
    expect(size.isSet).toBe(false)
  })

  test('has nothing to reset once a prop is back where it was', async () => {
    const {orb, sheet} = await setup({
      staticOverrides: {byObject: {Orb: {size: 0.55}}},
    })
    const box = sheet.object('Box', {
      point: types.custom<{x: number}>('demo/point', {
        default: {x: 1},
        sanitize: (json) => json as {x: number},
      }),
    })
    const panel = controls([orb.props, box.props])
    const [size, color, shape, , title] = panel.fields

    for (const field of panel.fields) {
      const original = field.value
      const other = {number: 1.5, rgba: '#0f0', boolean: false, custom: {x: 2}}
      field.set(
        other[field.type as keyof typeof other] ??
          (field.type === 'string' ? 'Moon' : 'cube'),
      )
      expect([field.name, field.isSet]).toEqual([field.name, true])
      field.set(original)
      expect([field.name, field.isSet]).toEqual([field.name, false])
    }

    // As the inputs give them: a slider with steps of 0.1, and no alpha.
    size.set('1.5')
    size.set('0.6')
    expect([size.isSet, size.value]).toEqual([false, 0.55])
    color.set('#00ff00')
    color.set('#ff0000')
    expect(color.isSet).toBe(false)

    shape.set('cube')
    title.set('Moon')
    panel.load({Hero: {Orb: {size: 0.55, shape: 'ball', title: 'Sun'}}})
    expect(panel.toJSON()).toEqual({Hero: {Orb: {title: 'Sun'}}})
  })

  testFull('wins over keyframes until it is reset', async () => {
    const {orb, sheet} = await setup(keyframedSize)
    const [size] = controls([orb.props.size]).fields
    sheet.sequence.position = 10
    expect(size.value).toBe(1)

    const seen: unknown[] = []
    const stop = size.onChange((value) => seen.push([value, size.isSet]))

    // Holds it there, though it's the value the keyframes have right now.
    size.set(1)
    getCoreTicker().tick()
    stop()
    expect(seen).toEqual([
      [1, false],
      [1, true],
    ])
    sheet.sequence.position = 5
    expect([size.value, size.isSet]).toEqual([1, true])

    size.set(0.2)
    expect(orb.value.size).toBe(0.2)
    size.reset()
    expect(orb.value.size).toBeCloseTo(0.5)
  })

  test('takes the text of an input', async () => {
    const {orb} = await setup()
    const [size, color, shape, spin] = controls([orb.props]).fields

    expect(size.set('1.5')).toBe(true)
    expect(size.set('')).toBe(false)
    expect(size.set('big')).toBe(false)
    expect(size.value).toBe(1.5)
    size.set('99')
    expect(size.value).toBe(2)

    color.set('#0000ff')
    expect(color.value).toMatchObject({r: 0, g: 0, b: 1, a: 0.5})
    color.set('#00ff00ff')
    expect(color.value).toMatchObject({r: 0, g: 1, b: 0, a: 1})
    expect(color.set('blue')).toBe(false)

    expect(shape.set('cube')).toBe(true)
    expect(shape.set('toString')).toBe(false)
    expect(shape.value).toBe('cube')
    expect(spin.set('no')).toBe(false)
  })

  test('keeps the values as JSON, and loads them again', async () => {
    const {orb, project, sheet} = await setup()
    const other = project.sheet('Hero', 'second').object('Orb', props)
    const panel = controls([orb.props, other.props.size])
    expect(panel.toJSON()).toEqual({})

    panel.set(orb.props.color, '#0000ffff')
    panel.set(orb.props.position.x, 2)
    panel.set(other.props.size, 0)
    const json = JSON.stringify(panel)
    expect(JSON.parse(json)).toEqual({
      Hero: {Orb: {color: '#0000ffff', position: {x: 2}}},
      'Hero@second': {Orb: {size: 0}},
    })

    panel.reset()
    panel.set(orb.props.title, 'gone after loading')
    panel.load(json)
    expect(sheet.object('Orb', props).value).toMatchObject({
      title: 'Orb',
      color: {r: 0, g: 0, b: 1, a: 1},
      position: {x: 2, y: 0},
    })
    expect(panel.toJSON()).toEqual(JSON.parse(json))
  })

  test('leaves out what does not belong when loading', async () => {
    const {orb} = await setup()
    const panel = controls([orb.props.size, orb.props.shape])
    panel.load({
      Hero: {
        Orb: {size: 'x', shape: 'cube', spin: false, nope: 1},
        Other: {size: 1},
      },
      Else: 4,
    })
    expect(panel.toJSON()).toEqual({Hero: {Orb: {shape: 'cube'}}})
    expect(orb.value.spin).toBe(true)

    for (const nothing of [null, undefined, '', '{', '[]', 3]) {
      panel.set(orb.props.size, 1.5)
      panel.load(nothing)
      expect(panel.toJSON()).toEqual({})
    }
  })

  test('calls back at once and on each change', async () => {
    const {orb} = await setup()
    const panel = controls([orb.props.size, orb.props.position.x])
    const onSize = jest.fn()
    const onAny = jest.fn()
    const stop = panel.fields[0].onChange(onSize)
    panel.onChange(onAny)
    expect(onSize.mock.calls).toEqual([[1]])
    expect(onAny.mock.calls).toEqual([[{}]])

    panel.set(orb.props.size, 0.5)
    getCoreTicker().tick()
    expect(onSize).toHaveBeenLastCalledWith(0.5)
    expect(onAny).toHaveBeenLastCalledWith({Hero: {Orb: {size: 0.5}}})

    stop()
    panel.reset()
    getCoreTicker().tick()
    expect(onSize).toHaveBeenCalledTimes(2)
    expect(onAny).toHaveBeenLastCalledWith({})
  })

  test('stops calling back when the objects are removed', async () => {
    const {sheet, orb} = await setup()
    const moon = sheet.object('Moon', props)
    const panel = controls([orb.props.size, moon.props.size])
    const fns = [jest.fn(), jest.fn(), jest.fn(), jest.fn()]
    const [onOrb, onMoon, onAny, onAnyStopped] = fns
    panel.fields[0].onChange(onOrb)
    panel.fields[1].onChange(onMoon)
    panel.onChange(onAny)
    const stop = panel.onChange(onAnyStopped)
    stop()
    const callsAfter = (size: number) => {
      for (const fn of fns) fn.mockClear()
      for (const field of panel.fields) field.set(size)
      getCoreTicker().tick()
      return fns.map((fn) => fn.mock.calls.length)
    }
    expect(callsAfter(0.2)).toEqual([1, 1, 1, 0])

    // The panel is still about the other object
    sheet.detachObject('Orb')
    expect(callsAfter(0.3)).toEqual([0, 1, 1, 0])

    sheet.unload()
    expect(callsAfter(0.4)).toEqual([0, 0, 0, 0])
    expect(stop).not.toThrow()
  })

  test('stops calling back when a callback removes the objects', async () => {
    const {sheet, orb} = await setup()
    const panel = controls([orb.props.size])
    const onAny = jest.fn(() => sheet.unload())
    panel.onChange(onAny)
    panel.set(orb.props.size, 0.5)
    getCoreTicker().tick()
    expect(onAny).toHaveBeenCalledTimes(1)
  })

  test('has each prop once, and only the ones it was given', async () => {
    const {orb} = await setup()
    const panel = controls([orb.props.position.y, orb.props.position])
    expect(panel.fields.map((field) => field.name)).toEqual(['y', 'x'])
    expect(() => panel.set(orb.props.size, 1)).toThrow(/"size" of "Orb"/)
    expect(() => panel.reset(orb.props.size)).toThrow()
  })
})
