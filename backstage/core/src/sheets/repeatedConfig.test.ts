/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import globals from '@unseenco/backstage-shared/globals'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {val} from '@unseenco/backstage/dataverse'
import type {ISheetPropsOptions} from '@unseenco/backstage/sheets/BackstageSheet'
import type {UnknownShorthandCompoundProps} from '@unseenco/backstage/propTypes/internals'

type Config = UnknownShorthandCompoundProps

let count = 0
const newSheet = () =>
  getProject(`repeated-config-${count++}`).sheet('Scene') as ISheet

const nudgeByOne = () => 1
const nudgeByTwo = () => 2
const pickRight = <T>(_: T, right: T) => right
const pickLeft = <T>(left: T) => left

/** Makes every prop type again on each call, as a component's render does. */
const inlineConfig = (): Config => ({
  shorthand: 0,
  nested: {x: 0, on: true, name: 'a'},
  number: types.number(0, {
    range: [0, 1],
    nudgeMultiplier: 0.1,
    precision: 2,
    label: 'Number',
  }),
  boolean: types.boolean(true),
  string: types.string('a', {interpolate: pickRight}),
  literal: types.stringLiteral('a', {a: 'A', b: 'B'}, {as: 'switch'}),
  rgba: types.rgba({r: 1, g: 0.5, b: 0, a: 1}),
  gradient: types.gradient([
    {color: '#ff0000', at: 0},
    {color: '#0000ff', at: 1},
  ]),
  image: types.image('a.png'),
  customImage: types.image('a.png', {interpolate: pickRight}),
  file: types.file('a.glb'),
  customFile: types.file('a.glb', {interpolate: pickRight}),
  path: types.path({
    points: [
      [0, 0, 0],
      [1, 1, 1],
    ],
  }),
  compound: types.compound(
    {
      inner: types.compound({deep: types.number(0, {range: [0, 1]})}),
      color: types.rgba(),
    },
    {label: 'Compound', groups: [{label: 'Group', props: ['color']}]},
  ),
})

const differentConfigs: [
  name: string,
  before: () => Config,
  after: () => Config,
][] = [
  ['a shorthand default', () => ({x: 0}), () => ({x: 1})],
  ['an added prop', () => ({x: 0}), () => ({x: 0, y: 0})],
  ['a removed prop', () => ({x: 0, y: 0}), () => ({x: 0})],
  [
    'the type of a prop',
    () => ({x: types.string('a')}),
    () => ({x: types.stringLiteral('a', {a: 'A'})}),
  ],
  [
    'a default',
    () => ({x: types.number(0, {range: [0, 1]})}),
    () => ({x: types.number(0.5, {range: [0, 1]})}),
  ],
  [
    'a range',
    () => ({x: types.number(0, {range: [0, 1]})}),
    () => ({x: types.number(0, {range: [0, 2]})}),
  ],
  [
    'a range that was not there',
    () => ({x: types.number(0)}),
    () => ({x: types.number(0, {range: [0, 1]})}),
  ],
  [
    'a label',
    () => ({x: types.number(0, {label: 'A'})}),
    () => ({x: types.number(0, {label: 'B'})}),
  ],
  [
    'a nudgeFn',
    () => ({x: types.number(0, {nudgeFn: nudgeByOne})}),
    () => ({x: types.number(0, {nudgeFn: nudgeByTwo})}),
  ],
  [
    'the options of a stringLiteral',
    () => ({x: types.stringLiteral('a', {a: 'A'})}),
    () => ({x: types.stringLiteral('a', {a: 'A', b: 'B'})}),
  ],
  [
    'a color too close to show in its hex code',
    () => ({x: types.rgba({r: 0.5, g: 0, b: 0, a: 1})}),
    () => ({x: types.rgba({r: 0.5001, g: 0, b: 0, a: 1})}),
  ],
  [
    'a range inside a compound',
    () => ({c: types.compound({x: types.number(0, {range: [0, 1]})})}),
    () => ({c: types.compound({x: types.number(0, {range: [0, 2]})})}),
  ],
  [
    'the groups of a compound',
    () => ({c: types.compound({x: 0})}),
    () => ({
      c: types.compound({x: 0}, {groups: [{label: 'G', props: ['x']}]}),
    }),
  ],
  ...(['boolean', 'string', 'image', 'file'] as const).flatMap((type) => {
    const make = (interpolate?: <T>(left: T, right: T) => T) => () => ({
      x: (types[type] as Function)(type === 'boolean' ? true : 'a', {
        interpolate,
      }),
    })
    return [
      [`the interpolate of ${type}`, make(pickRight), make(pickLeft)] as [
        string,
        () => Config,
        () => Config,
      ],
      [`an added interpolate of ${type}`, make(), make(pickRight)] as [
        string,
        () => Config,
        () => Config,
      ],
    ]
  }),
]

const declarations: [
  name: string,
  declare: (
    sheet: ISheet,
    config: Config,
    opts?: ISheetPropsOptions,
  ) => ISheetObject<any>,
][] = [
  ['sheet.object', (sheet, config, opts) => sheet.object('Obj', config, opts)],
  ['sheet.props', (sheet, config, opts) => sheet.props(config, opts)],
]

describe.each(declarations)('calling %s again', (_name, declare) => {
  test('accepts an equal config whose prop types are made again', () => {
    const sheet = newSheet()
    const first = declare(sheet, inlineConfig())
    expect(declare(sheet, inlineConfig())).toBe(first)
  })

  test.each(differentConfigs)(
    'throws for a change to %s',
    (_, before, after) => {
      const sheet = newSheet()
      declare(sheet, before())
      expect(() => declare(sheet, after())).toThrow(
        /twice, with different values/,
      )
      // What it was declared with still counts, not what was refused.
      expect(() => declare(sheet, before())).not.toThrow()
    },
  )

  test('{reconfigure: true} takes a changed range', () => {
    const sheet = newSheet()
    const config = (max: number) => ({x: types.number(5, {range: [0, max]})})
    const obj = declare(sheet, config(10))
    declare(sheet, config(20), {reconfigure: true})
    expect(() => declare(sheet, config(20))).not.toThrow()
    expect(() => declare(sheet, config(10))).toThrow(/twice/)
    expect(obj.value.x).toBe(5)
  })

  test('compares with the config given to obj.reconfigure()', () => {
    const sheet = newSheet()
    const before = () => ({x: types.number(0, {range: [0, 1]})})
    const after = () => ({y: types.number(0, {range: [0, 1]})})
    const obj = declare(sheet, before())
    obj.reconfigure(after())

    expect(declare(sheet, after())).toBe(obj)
    expect(() => declare(sheet, before())).toThrow(/twice/)

    declare(sheet, before(), {reconfigure: true})
    expect(obj.value).toEqual({x: 0})
  })
})

describe.each(['production', 'development'])(
  '{reconfigure: true} in %s',
  (env) => {
    const original = process.env.NODE_ENV
    beforeEach(() => {
      process.env.NODE_ENV = env
    })
    afterEach(() => {
      process.env.NODE_ENV = original
    })

    const before = () => ({x: types.number(0, {range: [0, 1]})})
    const after = () => ({
      y: types.number(2, {range: [0, 5]}),
      z: types.number(3, {range: [0, 5]}),
    })
    const configOf = (obj: ISheetObject<any>) =>
      privateAPI(obj).template.staticConfig

    describe.each(declarations)('%s', (_name, declare) => {
      test('replaces the props and applies the options', () => {
        const sheet = newSheet()
        const obj = declare(sheet, before())
        const again = declare(sheet, after(), {
          reconfigure: true,
          transient: ['y'],
          static: ['z'],
        })

        expect(again).toBe(obj)
        expect(obj.value).toEqual({y: 2, z: 3})
        const {template} = privateAPI(obj)
        expect(template.isTransientPropPath(['y'])).toBe(true)
        expect(template.isStaticPropPath(['z'])).toBe(true)
      })

      test('keeps the config when it is equal, and still applies the options', () => {
        const sheet = newSheet()
        const obj = declare(sheet, after())
        const config = configOf(obj)
        declare(sheet, after(), {reconfigure: true, static: ['z']})
        expect(configOf(obj)).toBe(config)
        expect(privateAPI(obj).template.isStaticPropPath(['z'])).toBe(true)

        declare(sheet, before(), {reconfigure: true})
        const reconfigured = configOf(obj)
        expect(reconfigured).not.toBe(config)
        declare(sheet, before(), {reconfigure: true})
        expect(configOf(obj)).toBe(reconfigured)
      })

      test('counts props added with addProps() and obj.reconfigure()', () => {
        const sheet = newSheet()
        const obj = declare(sheet, before())
        obj.addProps(after())
        const added = configOf(obj)
        declare(sheet, {...before(), ...after()}, {reconfigure: true})
        expect(configOf(obj)).toBe(added)

        declare(sheet, before(), {reconfigure: true})
        expect(obj.value).toEqual({x: 0})

        obj.reconfigure(after())
        declare(sheet, before(), {reconfigure: true})
        expect(obj.value).toEqual({x: 0})
      })

      test('without it, a different config throws in development only', () => {
        const sheet = newSheet()
        const obj = declare(sheet, before())
        const config = configOf(obj)
        if (env === 'production') {
          expect(declare(sheet, after())).toBe(obj)
        } else {
          expect(() => declare(sheet, after())).toThrow(/twice/)
        }
        expect(configOf(obj)).toBe(config)
      })
    })

    test('deletes the saved values of removed props', async () => {
      const project = getProject(`repeated-config-${count++}`, {
        state: {
          definitionVersion: globals.currentProjectStateDefinitionVersion,
          revisionHistory: ['rev'],
          sheetsById: {
            Scene: {staticOverrides: {byObject: {Obj: {x: 0.5, kept: 7}}}},
          },
        },
      })
      await project.ready
      const sheet = project.sheet('Scene')
      const full = () => ({...before(), kept: 0})
      const obj = sheet.object('Obj', full())
      expect(obj.value).toEqual({x: 0.5, kept: 7})

      sheet.object('Obj', {kept: 0}, {reconfigure: true})
      expect(obj.value).toEqual({kept: 7})
      sheet.object('Obj', full(), {reconfigure: true})
      expect(obj.value).toEqual({x: 0, kept: 7})
    })

    test('sheet.object() applies the options only it takes', () => {
      const sheet = newSheet()
      const source = sheet.object('Source', {a: 0})
      const obj = sheet.object('Obj', before())
      const {template} = privateAPI(obj)
      const declareWith = (config: Config, n: number) =>
        sheet.object('Obj', config, {
          reconfigure: true,
          shared: `Shared ${n}`,
          showPropsOf: n === 1 ? [source] : [],
          visible: n !== 1,
          outlineOrder: n,
          typeLabel: `Label ${n}`,
        })
      const expectOptions = (n: number) => {
        expect(val(template.sharedLinkPointer)?.objectKey).toBe(`Shared ${n}`)
        expect(template.showPropsOf).toEqual(
          n === 1 ? [privateAPI(source)] : [],
        )
        expect(template.isVisibleInOutline()).toBe(n !== 1)
        expect(template.getOutlineOrder()).toBe(n)
        expect(val(template.typeLabelPointer)).toBe(`Label ${n}`)
      }

      declareWith(after(), 1)
      expectOptions(1)
      declareWith(after(), 2)
      expectOptions(2)
    })
  },
)
