import {pointer} from '@unseenco/backstage/dataverse'
import {isPlainObject as lodashIsPlainObject} from 'lodash-es'
import {runInNewContext} from 'vm'
import isPlainObject from './isPlainObject'

class Point {
  x = 0
}

describe(`isPlainObject()`, () => {
  test.each<[string, unknown, boolean]>([
    ['{}', {}, true],
    ['an object with props', {a: {b: 1}}, true],
    ['an object with no prototype', Object.create(null), true],
    ['parsed JSON', JSON.parse('{"a": 1}'), true],
    ['an object of another realm', runInNewContext('({a: 1})'), true],
    ['an object with its own `constructor`', {constructor: 'x'}, true],
    ['an array', [], false],
    ['a class instance', new Point(), false],
    ['a date', new Date(), false],
    ['a map', new Map(), false],
    ['a function', () => {}, false],
    ['a pointer', pointer({root: {}, path: []}), false],
    ['a child of an object', Object.create({a: 1}), false],
    ['a grandchild of nothing', Object.create(Object.create(null)), false],
    ['null', null, false],
    ['undefined', undefined, false],
    ['a number', 1, false],
    ['a string', 'a', false],
  ])(`%s`, (_, value, expected) => {
    expect(isPlainObject(value)).toBe(expected)
    expect(lodashIsPlainObject(value)).toBe(expected)
  })
})
