import {cloneDeep, merge} from 'lodash-es'
import mergeDeep from './mergeDeep'
import type {SerializableMap} from './types'

describe(`mergeDeep()`, () => {
  test.each<[string, object, object | undefined]>([
    ['nested keys', {a: {b: 1, c: 2}, d: 3}, {a: {c: 4, e: 5}}],
    ['an object over a value', {a: 1}, {a: {b: 2}}],
    ['a value over an object', {a: {b: 2}}, {a: 1}],
    ['null', {a: {b: 2}, c: 1}, {a: null, c: {d: null}}],
    ['undefined over a value', {a: 1}, {a: undefined}],
    ['undefined under a new key', {}, {a: undefined}],
    ['arrays, by index', {a: [1, {b: 2}, 3]}, {a: [4, {c: 5}]}],
    ['an array over an object', {a: {b: 1}}, {a: [1]}],
    ['an object over an array', {a: [1, 2]}, {a: {b: 3}}],
    ['nothing', {a: {b: 1}}, undefined],
  ])(`does what lodash's merge does: %s`, (_, base, override) => {
    expect(
      mergeDeep(base as SerializableMap, override as SerializableMap),
    ).toStrictEqual(merge(cloneDeep(base), cloneDeep(override)))
  })

  test(`changes neither side, and shares no object with them`, () => {
    const base = {a: {b: [{c: 1}]}, d: {e: 1}}
    const override = {a: {b: [{f: 2}]}, g: {h: 3}}
    const before = JSON.stringify([base, override])

    const result = mergeDeep(
      base as unknown as SerializableMap,
      override as unknown as SerializableMap,
    ) as unknown as typeof base & typeof override

    expect(JSON.stringify([base, override])).toBe(before)
    expect(result.a).not.toBe(base.a)
    expect(result.a.b[0]).not.toBe(base.a.b[0])
    expect(result.d).not.toBe(base.d)
    expect(result.g).not.toBe(override.g)
  })

  test(`doesn't merge into a class instance`, () => {
    class Custom {
      x = 1
    }
    const instance = new Custom()

    const result = mergeDeep({a: instance} as unknown as SerializableMap, {
      a: {y: 2},
    })

    expect(result.a).toEqual({y: 2})
    expect(instance).toEqual(new Custom())
  })

  test(`a key named __proto__ doesn't reach Object.prototype`, () => {
    mergeDeep({}, JSON.parse('{"__proto__": {"polluted": true}}'))

    expect(({} as {polluted?: boolean}).polluted).toBeUndefined()
  })
})
