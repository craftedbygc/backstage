import * as types from '@unseenco/backstage/propTypes'
import {collectValues, planPaste} from './matchCopiedValues'

const source = types.compound({
  opacity: types.number(1),
  label: types.string('a'),
  visible: types.boolean(true),
  pos: types.compound({x: types.number(0), y: types.number(0)}),
  mode: types.stringLiteral('a', {a: 'A', b: 'B'}),
})

const values: Record<string, unknown> = {
  opacity: 0.5,
  label: 'hi',
  visible: false,
  'pos/x': 3,
  'pos/y': 4,
  mode: 'b',
}

describe('collectValues', () => {
  test('lists every simple prop with its value, skipping missing ones', () => {
    const got = collectValues(source, (p) => values[p.join('/')])
    expect(got.map((c) => c.path.join('/'))).toEqual([
      'opacity',
      'label',
      'visible',
      'pos/x',
      'pos/y',
      'mode',
    ])
    const partial = collectValues(source, (p) =>
      p[0] === 'opacity' ? 1 : undefined,
    )
    expect(partial).toHaveLength(1)
  })
})

describe('planPaste', () => {
  const copied = collectValues(source, (p) => values[p.join('/')])

  test('applies every prop to an identical config', () => {
    const plan = planPaste(copied, source)
    expect(plan.skipped).toBe(0)
    expect(plan.apply).toHaveLength(6)
  })

  test('skips props that are missing or of another type', () => {
    const target = types.compound({
      opacity: types.number(1),
      label: types.number(0), // same path, other type
      pos: types.compound({x: types.number(0)}), // pos/y missing
    })
    const plan = planPaste(copied, target)
    expect(plan.apply.map((a) => a.path.join('/'))).toEqual([
      'opacity',
      'pos/x',
    ])
    expect(plan.skipped).toBe(4)
  })

  test('skips sequenced props and values the target rejects', () => {
    const target = types.compound({
      opacity: types.number(1),
      mode: types.stringLiteral('x', {x: 'X', y: 'Y'}),
    })
    const plan = planPaste(copied, target, (p) => p[0] === 'opacity')
    expect(plan.apply).toEqual([])
    expect(plan.skipped).toBe(6)
  })

  test('an undefined target config skips everything', () => {
    expect(planPaste(copied, undefined)).toEqual({apply: [], skipped: 6})
  })
})

test('a new kind of value only pastes on its own type', () => {
  const list = (name: string) =>
    types.custom(name, {
      default: [0],
      sanitize: (json) => (Array.isArray(json) ? json : undefined),
    })
  const copied = collectValues(types.compound({a: list('acme/a')}), () => [1])
  const pastedOn = (a: ReturnType<typeof list>) =>
    planPaste(copied, types.compound({a})).apply.length
  expect(pastedOn(list('acme/a'))).toBe(1)
  expect(pastedOn(list('acme/b'))).toBe(0)
})
