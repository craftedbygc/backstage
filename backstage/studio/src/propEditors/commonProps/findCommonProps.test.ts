import {types as t} from '@unseenco/backstage/coreExports'
import type {UnknownShorthandCompoundProps} from '@unseenco/backstage'
import {findCommonProps} from './findCommonProps'

const common = (...objects: UnknownShorthandCompoundProps[]) =>
  findCommonProps(objects.map((props) => t.compound(props)))

describe('findCommonProps()', () => {
  test('takes props with the same path and type', () => {
    const {props} = common(
      {x: 0, name: 'a', size: 1, position: {x: 0, y: 0}},
      {x: 5, name: 3, position: {y: 0, z: 0}, other: true},
    )
    expect(Object.keys(props)).toEqual(['x', 'position'])
    expect(Object.keys((props.position as any).props)).toEqual(['y'])
  })

  test('leaves out compounds with nothing in common, and inherited names', () => {
    const {props} = common(
      {position: {x: 0}, toString: 0},
      {position: {y: 0}},
      {position: {x: 0, y: 0}},
    )
    expect(props).toEqual({})
  })

  test('a number is a plain field where the ranges differ', () => {
    const inRange = (max: number) => ({
      a: t.number(0, {range: [0, max]}),
      b: t.number(0, {range: [0, 1]}),
    })
    const {props} = common(inRange(1), inRange(2)) as any
    expect(props.a.range).toBe(undefined)
    expect(props.b.range).toEqual([0, 1])
  })

  test('a number has the decimals of the most precise', () => {
    const {props} = common(
      {a: t.number(0, {precision: 0}), b: t.number(0, {precision: 1})},
      {a: t.number(0, {precision: 2}), b: t.number(0, {precision: 1})},
    ) as any
    expect([props.a.precision, props.b.precision]).toEqual([2, 1])
    // 3 unless the project says otherwise
    const withDefault = common({a: t.number(0, {precision: 0})}, {a: 0}) as any
    expect(withDefault.props.a.precision).toBe(3)
  })

  test('dragging a number takes the smallest step', () => {
    const {props} = common(
      {a: t.number(0, {nudgeMultiplier: 10}), b: 0},
      {a: t.number(0, {nudgeMultiplier: 0.1}), b: 0},
      {a: 0, b: 0},
    ) as any
    expect(props.a.nudgeMultiplier).toBe(0.1)
    expect(props.b.nudgeMultiplier).toBe(undefined)
  })

  test('string literals need the same options, in any order', () => {
    const left = t.stringLiteral('l', {l: 'Left', r: 'Right'})
    const right = t.stringLiteral('r', {r: 'R', l: 'L'})
    const other = t.stringLiteral('l', {l: 'Left', c: 'Centre'})
    expect(Object.keys(common({a: left}, {a: right}).props)).toEqual(['a'])
    expect(common({a: left}, {a: other}).props).toEqual({})
  })

  test('keeps the groups of the first that still have props', () => {
    const {groups} = findCommonProps([
      t.compound(
        {a: 0, b: 0, c: 0},
        {
          groups: [
            {label: 'One', props: ['a', 'b']},
            {label: 'Two', props: ['c']},
          ],
        },
      ),
      t.compound({b: 0}),
    ])
    expect(groups).toEqual([{label: 'One', props: ['b']}])
  })

  test('custom types keep their control where all have the same one', () => {
    const dial = (name: string) => t.custom(name, {extends: t.number(0)})
    const point = (name: string) =>
      t.custom(name, {default: {x: 0}, sanitize: () => ({x: 0})})
    const {props} = common(
      {
        a: dial('acme/a'),
        b: dial('acme/a'),
        p: point('acme/p'),
        q: point('acme/p'),
      },
      {
        a: dial('acme/a'),
        b: dial('acme/b'),
        p: point('acme/p'),
        q: point('acme/q'),
      },
    ) as any
    expect(props.a.custom.name).toBe('acme/a')
    // Both are numbers, so a number field fits
    expect(props.b).toMatchObject({type: 'number', custom: undefined})
    expect(props.p.custom.name).toBe('acme/p')
    expect(props.q).toBe(undefined)
  })
})
