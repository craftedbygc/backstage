/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import {types} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {arePropConfigsEqual} from './arePropConfigsEqual'

type Point = {x: number; y?: number}
const point = (value: Point) =>
  types.custom('acme/point', {
    default: value,
    sanitize: (json: $IntentionalAny): Point | undefined =>
      typeof json?.x === 'number' ? json : undefined,
    interpolate: (a, b, t) => ({x: a.x + (b.x - a.x) * t}),
  })
const dial = (value: number) =>
  types.custom('acme/dial', {
    extends: types.number(value, {range: [0, 360]}),
    label: 'Turn',
    format: 'degrees',
    editorOptions: {ticks: 12},
  })

describe('types.custom(): extending a type', () => {
  test('keeps everything of the type, and names its editor', () => {
    const conf = dial(90)
    expect(conf).toMatchObject({
      type: 'number',
      default: 90,
      range: [0, 360],
      label: 'Turn',
      custom: {
        name: 'acme/dial',
        format: 'degrees',
        editorOptions: {ticks: 12},
      },
    })
    expect(conf.deserializeAndSanitize(400)).toBe(
      types.number(90, {range: [0, 360]}).deserializeAndSanitize(400),
    )
    expect(conf.deserializeAndSanitize('90')).toBe(undefined)
  })

  test('sanitize runs after the check of the type, and its result is checked too', () => {
    const seen: unknown[] = []
    const even = types.custom('acme/even', {
      extends: types.number(2),
      sanitize: (value) => {
        seen.push(value)
        if (value === 8) return 'eight' as never
        return value % 2 === 0 ? value : undefined
      },
    })
    seen.length = 0
    expect(['4', 3, 4, 8].map((v) => even.deserializeAndSanitize(v))).toEqual([
      undefined,
      undefined,
      4,
      undefined,
    ])
    expect(seen).toEqual([3, 4, 8])
  })

  test('can extend another custom type', () => {
    const conf = types.custom('acme/knob', {extends: dial(1)})
    expect(conf.custom).toEqual({name: 'acme/knob', format: 'degrees'})
    expect(conf.label).toBe('Turn')
  })
})

describe('types.custom(): a new kind of value', () => {
  test('checks values, and holds without interpolate', () => {
    const conf = types.custom('acme/list', {
      default: [1],
      sanitize: (json) => (Array.isArray(json) ? json : undefined),
    })
    expect(conf.type).toBe('custom')
    expect(conf.default).toEqual([1])
    expect(conf.deserializeAndSanitize({})).toBe(undefined)
    expect(conf.interpolate([1], [2], 0.9)).toEqual([1])
    expect(point({x: 0}).interpolate({x: 0}, {x: 10}, 0.5)).toEqual({x: 5})
  })

  test('the same saved value gives the same object', () => {
    const conf = types.custom('acme/copy', {
      default: {x: 0},
      sanitize: (json: $IntentionalAny) => ({x: json.x as number}),
    })
    const saved = {x: 1}
    expect(conf.deserializeAndSanitize(saved)).toBe(
      conf.deserializeAndSanitize(saved),
    )
  })

  test('a value replaces the one underneath whole', async () => {
    const conf = point({x: 0, y: 5})
    const merged = deepMergeWithCache(
      {p: conf.default, q: {a: 1, b: 2}} as $IntentionalAny,
      {p: {x: 1}, q: {a: 3}} as $IntentionalAny,
      new WeakMap(),
    )
    expect(merged).toEqual({p: {x: 1}, q: {a: 3, b: 2}})

    const {sheet, studio, ticker} = await setupTestSheet({
      staticOverrides: {byObject: {}},
    })
    const obj = sheet.publicApi.object('Custom', {p: conf})
    studio.transaction(({set}) => set(obj.props.p, {x: 1}))
    ticker.tick()
    expect(obj.value.p).toEqual({x: 1})
    studio.transaction(({unset}) => unset(obj.props))
    ticker.tick()
    expect(obj.value.p).toEqual({x: 0, y: 5})
  })

  test('a saved value that is not valid is ignored, not deleted', async () => {
    const saved = {Custom: {p: {wrong: true}}}
    const {sheet, ticker} = await setupTestSheet({
      staticOverrides: {byObject: saved as $IntentionalAny},
    })
    const obj = sheet.publicApi.object('Custom', {p: point({x: 7})})
    ticker.tick()
    expect(obj.value.p).toEqual({x: 7})
  })
})

test('keyframes: false', async () => {
  const {sheet} = await setupTestSheet({staticOverrides: {byObject: {}}})
  const still = types.custom('acme/still', {
    extends: types.number(0),
    keyframes: false,
  })
  expect(still.custom).toEqual({name: 'acme/still', keyframes: false})
  expect(types.custom('acme/still-2', {extends: still}).custom?.keyframes).toBe(
    false,
  )
  const {template} = privateAPI(
    sheet.publicApi.object('Still', {still, dial: dial(0)}),
  )
  expect(template.isNonSequencablePropPath(['still'])).toBe(true)
  expect(template.isNonSequencablePropPath(['dial'])).toBe(false)
})

test('a type made again inline is the same config', () => {
  const props = (p: $IntentionalAny) => types.compound({p})
  expect(arePropConfigsEqual(props(point({x: 1})), props(point({x: 1})))).toBe(
    true,
  )
  expect(arePropConfigsEqual(props(point({x: 1})), props(point({x: 2})))).toBe(
    false,
  )
  expect(arePropConfigsEqual(props(dial(1)), props(types.number(1)))).toBe(
    false,
  )
})

test('mistakes are explained', () => {
  const custom = types.custom as $IntentionalAny
  const ok = {default: 1, sanitize: (v: unknown) => v}
  expect(() => custom('a', ok)).toThrow(/3 or more characters/)
  expect(() => custom('acme/x', {})).toThrow(/needs either "extends"/)
  expect(() => custom('acme/x', {extends: 5})).toThrow(/must be a prop type/)
  expect(() => custom('acme/x', {extends: types.compound({a: 1})})).toThrow(
    /can't be a compound/,
  )
  expect(() =>
    custom('acme/x', {extends: types.number(1), sanitize: () => undefined}),
  ).toThrow(/doesn't accept the default value/)
  expect(() => custom('acme/x', {...ok, default: undefined})).toThrow(
    /options\.default/,
  )
  expect(() => types.file('', {accept: ['glb']})).toThrow(/with their dot/)
  expect(types.file('', {accept: ['.glb']}).accept).toEqual(['.glb'])
})
