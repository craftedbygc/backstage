/*
 * @jest-environment jsdom
 */
import {
  allocateAutoName,
  buildAutoBaseName,
  describePropsForName,
  describeTargetsForName,
  resetAutoNamesForTests,
} from './autoRegisterNaming'

const el = (html: string): Element => {
  const host = document.createElement('div')
  host.innerHTML = html
  return host.firstElementChild!
}

describe('auto-registration names', () => {
  beforeEach(() => resetAutoNamesForTests())

  test('describes targets by id, first class or tag', () => {
    expect(describeTargetsForName([el('<i id="a" class="x"></i>')])).toBe('#a')
    expect(describeTargetsForName([el('<i class="x y"></i>')])).toBe('.x')
    expect(describeTargetsForName([el('<section></section>')])).toBe('section')
    expect(describeTargetsForName([{x: 1}])).toBe('object')
    expect(describeTargetsForName([() => {}])).toBe('')
  })

  test('counts further distinct targets', () => {
    const a = el('<i class="a"></i>')
    const b = el('<i class="b"></i>')
    const c = el('<i class="c"></i>')
    expect(describeTargetsForName([a, a, a])).toBe('.a')
    expect(describeTargetsForName([a, b, c])).toBe('.a +2')
  })

  test('lists properties, long names for x, y, z shortened', () => {
    expect(describePropsForName(['translateX', 'rotate', 'x'])).toBe(
      'x, rotate',
    )
    expect(describePropsForName(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c +2')
  })

  test('builds a name from the id, or from targets and props', () => {
    expect(
      buildAutoBaseName({
        id: ' hero ',
        targets: [],
        props: [],
        isTimeline: false,
      }),
    ).toBe('hero')
    expect(
      buildAutoBaseName({
        targets: [el('<i class="box"></i>')],
        props: ['x', 'rotate'],
        isTimeline: false,
      }),
    ).toBe('.box x, rotate')
    expect(buildAutoBaseName({targets: [], props: [], isTimeline: true})).toBe(
      'timeline',
    )
    expect(buildAutoBaseName({targets: [], props: [], isTimeline: false})).toBe(
      'animation',
    )
  })

  test('keeps names short and free of slashes', () => {
    const name = buildAutoBaseName({
      id: 'a/b ' + 'z'.repeat(100),
      targets: [],
      props: [],
      isTimeline: false,
    })
    expect(name).not.toContain('/')
    expect(name.length).toBeLessThanOrEqual(56)
  })

  test('numbers repeats and reuses freed slots', () => {
    const first = allocateAutoName('s', 'a')
    const second = allocateAutoName('s', 'a')
    const third = allocateAutoName('s', 'a')
    expect([first.name, second.name, third.name]).toEqual(['a', 'a 2', 'a 3'])
    second.release()
    second.release()
    expect(allocateAutoName('s', 'a').name).toBe('a 2')
    expect(allocateAutoName('other', 'a').name).toBe('a')
  })
})
