import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import {stableVal} from './stableVal'

describe('stableVal', () => {
  test('reruns the outer prism only when the answer changes', () => {
    const state = new Atom({a: {x: 1}, b: 1})
    let runs = 0
    const outer = prism(() => {
      runs++
      return stableVal('a', () => ({...val(state.pointer).a}), [])
    })
    const stop = outer.onStale(() => {})

    const first = outer.getValue()
    expect(first).toEqual({x: 1})

    state.setByPointer((p) => p.b, 2)
    expect(outer.getValue()).toBe(first)
    expect(runs).toBe(1)

    state.setByPointer((p) => p.a.x, 2)
    expect(outer.getValue()).toEqual({x: 2})
    expect(runs).toBe(2)
    stop()
  })
})
