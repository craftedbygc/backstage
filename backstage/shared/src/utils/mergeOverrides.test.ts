import {toGradient} from '@unseenco/backstage-shared/gradients/gradient'
import {decorateRgba} from './color'
import {mergeOverrides} from './mergeOverrides'
import {markWholeValue} from './wholeValues'

const gradient = (...places: number[]) =>
  toGradient(places.map((at) => ({color: '#ff0000', at})))!

test('lays one map over the other, without changing either', () => {
  const base = {a: 1, nested: {x: 1, y: 1}}
  const override = {b: 2, nested: {y: 2, z: 2}}
  const merged = mergeOverrides(base, override)
  expect(merged).toEqual({a: 1, b: 2, nested: {x: 1, y: 2, z: 2}})
  ;(merged.nested as {x: number}).x = 5
  expect(base.nested.x).toBe(1)
  expect(mergeOverrides(undefined, undefined)).toEqual({})
  expect(mergeOverrides({a: 1}, {a: undefined})).toEqual({a: 1})
})

test('replaces a list, a path and a custom value whole', () => {
  const three = gradient(0, 0.5, 1)
  const two = gradient(0, 1)
  expect(mergeOverrides({p: three}, {p: two}).p).toBe(two)
  expect(mergeOverrides({p: three}, undefined).p).toBe(three)
  const custom = markWholeValue({x: 1})
  expect(mergeOverrides({p: {x: 0, y: 0}}, {p: custom}).p).toBe(custom)
})

test('a colour is still one that turns into text', () => {
  const color = decorateRgba({r: 1, g: 0, b: 0, a: 1})
  expect(`${mergeOverrides({p: color}, undefined).p}`).toBe('#ff0000')
})
