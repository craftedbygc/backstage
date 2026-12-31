import {produce} from 'immer'
import cloneDeep from './cloneDeep'

describe(`cloneDeep()`, () => {
  test(`every object and array is new`, () => {
    const value = {a: {b: [1, {c: 'd'}]}, e: undefined, f: null}
    const clone = cloneDeep(value)

    expect(clone).toStrictEqual(value)
    expect(clone).not.toBe(value)
    expect(clone.a).not.toBe(value.a)
    expect(clone.a.b).not.toBe(value.a.b)
    expect(clone.a.b[1]).not.toBe(value.a.b[1])
  })

  test(`primitives are returned as they are`, () => {
    for (const value of [1, 'a', true, null, undefined, NaN]) {
      expect(cloneDeep(value)).toBe(value)
    }
  })

  test(`class instances and functions stay the same ones`, () => {
    class Custom {
      #secret = 1
      get secret() {
        return this.#secret
      }
    }
    const value = {instance: new Custom(), toString: () => '#fff'}
    const clone = cloneDeep(value)

    expect(clone.instance).toBe(value.instance)
    expect(clone.toString).toBe(value.toString)
  })

  test(`a key named __proto__ stays a key`, () => {
    const clone = cloneDeep(JSON.parse('{"__proto__": {"a": 1}}'))

    expect(Object.keys(clone)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(clone)).toBe(Object.prototype)
  })

  test(`copies an immer draft, as Studio's transactions have`, () => {
    const state = {tracks: {a: {keyframes: [{value: 1}]}}, copy: {} as object}
    const next = produce(state, (draft) => {
      draft.copy = cloneDeep(draft.tracks)
      draft.tracks.a.keyframes[0].value = 2
    })

    expect(next.copy).toEqual({a: {keyframes: [{value: 1}]}})
  })
})
