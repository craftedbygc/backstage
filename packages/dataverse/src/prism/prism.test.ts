/*
 * @jest-environment jsdom
 */
import Atom from '../Atom'
import {val} from '../val'
import {pointerToPrism} from '../pointerToPrism'
import Ticker from '../Ticker'
import type {$FixMe, $IntentionalAny} from '../types'
import iterateAndCountTicks from './iterateAndCountTicks'
import prism from './prism'
import type {Prism} from './Interface'

describe('prism', () => {
  let ticker: Ticker
  beforeEach(() => {
    ticker = new Ticker()
  })

  it('should work', () => {
    const o = new Atom({foo: 'foo'})
    const d = prism(() => {
      return val(o.pointer.foo) + 'boo'
    })
    expect(d.getValue()).toEqual('fooboo')

    const changes: Array<$FixMe> = []
    d.onChange(ticker, (c) => {
      changes.push(c)
    })

    o.reduce(({foo}) => ({foo: 'foo2'}))
    ticker.tick()
    expect(changes).toMatchObject(['foo2boo'])
  })
  it('should only collect immediate dependencies', () => {
    const aD = prism(() => 1)
    const bD = prism(() => aD.getValue() * 2)
    const cD = prism(() => {
      return bD.getValue()
    })
    expect(cD.getValue()).toEqual(2)
    const unsubscribe = cD.keepHot()
    expect((cD as $IntentionalAny)._deps.length).toEqual(1)
    unsubscribe()
  })

  describe('prism.ref()', () => {
    it('should work', () => {
      const theAtom: Atom<number> = new Atom(2)

      const isEvenD = prism((): {isEven: boolean} => {
        const ref = prism.ref<{isEven: boolean} | undefined>('cache', undefined)
        const currentN = val(theAtom.pointer)

        const isEven = currentN % 2 === 0
        if (ref.current && ref.current.isEven === isEven) {
          return ref.current
        } else {
          ref.current = {isEven}
          return ref.current
        }
      })

      const iterator = iterateAndCountTicks(isEvenD)

      theAtom.reduce(() => 3)

      expect(iterator.next().value).toMatchObject({
        value: {isEven: false},
        ticks: 0,
      })
      theAtom.reduce(() => 5)
      theAtom.reduce(() => 7)
      expect(iterator.next().value).toMatchObject({
        value: {isEven: false},
        ticks: 1,
      })
      theAtom.reduce(() => 2)
      theAtom.reduce(() => 4)
      expect(iterator.next().value).toMatchObject({
        value: {isEven: true},
        ticks: 1,
      })
      expect(iterator.next().value).toMatchObject({
        value: {isEven: true},
        ticks: 0,
      })
    })
  })

  describe('prism.effect()', () => {
    it('should work', async () => {
      let iteration = 0
      const sequence: unknown[] = []
      let deps: unknown[] = []

      const a = new Atom('a')

      const prsm = prism(() => {
        const n = val(a.pointer)
        const iterationAtTimeOfCall = iteration
        sequence.push({prismCall: iterationAtTimeOfCall})

        prism.effect(
          'f',
          () => {
            sequence.push({effectCall: iterationAtTimeOfCall})
            return () => {
              sequence.push({cleanupCall: iterationAtTimeOfCall})
            }
          },
          [...deps],
        )

        return n
      })

      const untap = prsm.onChange(ticker, (change) => {
        sequence.push({change})
      })

      expect(sequence).toMatchObject([{prismCall: 0}, {effectCall: 0}])
      sequence.length = 0

      iteration++
      a.set('b')
      ticker.tick()
      expect(sequence).toMatchObject([{prismCall: 1}, {change: 'b'}])
      sequence.length = 0

      deps = [1]
      iteration++
      a.set('c')
      ticker.tick()
      expect(sequence).toMatchObject([
        {prismCall: 2},
        {cleanupCall: 0},
        {effectCall: 2},
        {change: 'c'},
      ])
      sequence.length = 0

      untap()

      // takes a tick before untap takes effect
      await new Promise((resolve) => setTimeout(resolve, 1))
      expect(sequence).toMatchObject([{cleanupCall: 2}])
    })
  })

  describe('prism.memo()', () => {
    it('should work', async () => {
      let iteration = 0
      const sequence: unknown[] = []
      let deps: unknown[] = []

      const a = new Atom('a')

      const prsm = prism(() => {
        const n = val(a.pointer)
        const iterationAtTimeOfCall = iteration
        sequence.push({prismCall: iterationAtTimeOfCall})

        const resultOfMemo = prism.memo(
          'memo',
          () => {
            sequence.push({memoCall: iterationAtTimeOfCall})
            return iterationAtTimeOfCall
          },
          [...deps],
        )

        sequence.push({resultOfMemo})

        return n
      })

      const untap = prsm.onChange(ticker, (change) => {
        sequence.push({change})
      })

      expect(sequence).toMatchObject([
        {prismCall: 0},
        {memoCall: 0},
        {resultOfMemo: 0},
      ])
      sequence.length = 0

      iteration++
      a.set('b')
      ticker.tick()
      expect(sequence).toMatchObject([
        {prismCall: 1},
        {resultOfMemo: 0},
        {change: 'b'},
      ])
      sequence.length = 0

      deps = [1]
      iteration++
      a.set('c')
      ticker.tick()
      expect(sequence).toMatchObject([
        {prismCall: 2},
        {memoCall: 2},
        {resultOfMemo: 2},
        {change: 'c'},
      ])
      sequence.length = 0

      untap()
    })
  })

  describe(`prism.scope()`, () => {
    it('should prevent name conflicts', () => {
      const d = prism(() => {
        const thisNameWillBeUsedForBothMemos = 'blah'
        const a = prism.scope('a', () => {
          return prism.memo(thisNameWillBeUsedForBothMemos, () => 'a', [])
        })

        const b = prism.scope('b', () => {
          return prism.memo(thisNameWillBeUsedForBothMemos, () => 'b', [])
        })

        return {a, b}
      })
      expect(d.getValue()).toMatchObject({a: 'a', b: 'b'})
    })
  })

  describe('prism.source()', () => {
    const createSource = () => {
      let value = 0
      const listeners = new Set<(v: number) => void>()
      return {
        listeners,
        set: (v: number) => {
          value = v
          listeners.forEach((fn) => fn(v))
        },
        get: () => value,
        subscribe: (fn: (v: number) => void) => {
          listeners.add(fn)
          return () => void listeners.delete(fn)
        },
      }
    }

    test('supports several sources in the same prism', () => {
      const a = createSource()
      const b = createSource()
      const sum = prism(
        () =>
          prism.source(a.subscribe, a.get) + prism.source(b.subscribe, b.get),
      )
      const untap = sum.keepHot()
      expect(sum.getValue()).toBe(0)
      a.set(1)
      expect(sum.getValue()).toBe(1)
      b.set(2)
      expect(sum.getValue()).toBe(3)

      untap()
      expect(a.listeners.size).toBe(0)
      expect(b.listeners.size).toBe(0)
    })

    test('unsubscribes from sources that are no longer used', () => {
      const a = createSource()
      const b = createSource()
      const either = prism(() =>
        prism.source(a.subscribe, a.get) === 0
          ? prism.source(b.subscribe, b.get)
          : -1,
      )
      const untap = either.keepHot()
      expect(either.getValue()).toBe(0)
      expect(b.listeners.size).toBe(1)
      a.set(1)
      expect(either.getValue()).toBe(-1)
      expect(b.listeners.size).toBe(0)
      untap()
    })
  })

  test('a throwing listener does not stop other listeners from being called', () => {
    const atom = new Atom({a: 0})
    const ownTicker = new Ticker()
    const listener = jest.fn()
    pointerToPrism(atom.pointer.a).onChange(ownTicker, (v) => {
      if (v === 1) throw new Error('oops')
    })
    pointerToPrism(atom.pointer.a).onChange(ownTicker, listener)

    atom.setByPointer((p) => p.a, 1)
    expect(() => ownTicker.tick()).toThrow('oops')
    atom.setByPointer((p) => p.a, 2)
    ownTicker.tick()
    expect(listener.mock.calls).toEqual([[1], [2]])
  })

  describe('dependencies', () => {
    test('come and go', () => {
      const atom = new Atom({isA: true, a: 'a0', b: 'b0'})
      const a = prism(() => val(atom.pointer.a))
      const b = prism(() => val(atom.pointer.b))
      let runs = 0
      const pr = prism(() => {
        runs++
        return val(atom.pointer.isA) ? val(a) : val(b)
      })
      const stop = pr.keepHot()
      expect([a.isHot, b.isHot]).toEqual([true, false])

      atom.setByPointer((p) => p.isA, false)
      expect(pr.getValue()).toBe('b0')
      expect([a.isHot, b.isHot]).toEqual([false, true])
      atom.setByPointer((p) => p.a, 'a1')
      expect(pr.getValue()).toBe('b0')
      expect(runs).toBe(2)

      atom.reduce(() => ({isA: true, a: 'a2', b: 'b2'}))
      expect(pr.getValue()).toBe('a2')
      stop()
      expect([a.isHot, b.isHot]).toEqual([false, false])
    })

    test('are found again when there are many and they are read in another order', () => {
      const keys = Array.from({length: 40}, (_, i) => 'k' + i)
      const atom = new Atom({
        order: keys,
        values: Object.fromEntries(keys.map((key) => [key, 0])),
      })
      const read = prism(() =>
        val(atom.pointer.order).map((key) => val(atom.pointer.values[key])),
      )
      const stop = read.keepHot()
      const orders = [
        [...keys].reverse(),
        keys.filter((_, i) => i % 3),
        [...keys.slice(20), ...keys.slice(0, 20), ...keys.slice(5, 15)],
        ['k3'],
        keys,
      ]
      let next = 1
      for (const order of orders) {
        atom.setByPointer((p) => p.order, order)
        read.getValue()
        for (const key of [order[0], order[order.length - 1], 'k3', 'k30']) {
          atom.setByPointer((p) => p.values[key], next++)
          const {values} = atom.get()
          expect(read.getValue()).toEqual(order.map((k) => values[k]))
        }
      }
      stop()
      expect(pointerToPrism(atom.pointer.values.k3).isHot).toBe(false)
    })

    test('that have the same value again do not cause a calculation', () => {
      const atom = new Atom(1)
      const sign = prism(() => Math.sign(val(atom.pointer)))
      let runs = 0
      const pr = prism(() => {
        runs++
        return val(sign)
      })
      pr.keepHot()
      atom.set(2)
      pr.getValue()
      expect(runs).toBe(1)
      atom.set(-2)
      expect(pr.getValue()).toBe(-1)
      expect(runs).toBe(2)
    })
  })

  describe('listeners', () => {
    test('are called in the order they were added', () => {
      const atom = new Atom(0)
      const pr = prism(() => val(atom.pointer))
      const calls: string[] = []
      const add = (name: string) =>
        pr.onChange(ticker, (v) => calls.push(name + v))
      const stopA = add('a')
      add('b')
      add('c')
      atom.set(1)
      ticker.tick()
      stopA()
      add('a')
      atom.set(2)
      ticker.tick()
      expect(calls).toEqual(['a1', 'b1', 'c1', 'b2', 'c2', 'a2'])
    })

    test('can end their own subscription, and those of others', () => {
      const atom = new Atom(0)
      const pr = prism(() => val(atom.pointer))
      const calls: string[] = []
      const stops = ['a', 'b', 'c'].map((name) =>
        pr.onStale(() => {
          calls.push(name)
          if (name === 'a') {
            stops[0]()
            stops[1]()
          }
        }),
      )
      atom.set(1)
      expect(calls).toEqual(['a', 'c'])
      pr.getValue()
      atom.set(2)
      expect(calls).toEqual(['a', 'c', 'c'])
      stops[2]()
      expect(pr.isHot).toBe(false)
    })

    test('are not called after they end their subscription, if that was before the tick', () => {
      const atom = new Atom(0)
      const listener = jest.fn()
      const stop = pointerToPrism(atom.pointer).onChange(ticker, listener)
      atom.set(1)
      stop()
      ticker.tick()
      expect(listener).not.toHaveBeenCalled()
    })
  })

  describe('errors', () => {
    let error: jest.SpyInstance
    beforeEach(() => {
      error = jest.spyOn(console, 'error').mockImplementation(() => {})
    })
    afterEach(() => error.mockRestore())

    test('are logged, and the prism recovers', () => {
      const atom = new Atom({a: 0, b: 0})
      const seen: unknown[] = []
      const pr = prism(() => {
        const a = val(atom.pointer.a)
        if (a === 1) throw new Error('oops')
        return a + ',' + val(atom.pointer.b)
      })
      // The hooks and dependencies of whatever is calculated next are its own
      const outer = prism(() => {
        const value = val(pr)
        const count = prism.ref('count', 0)
        return `${value} ${++count.current}`
      })
      const stop = outer.onChange(ticker, (v) => seen.push(v), true)
      for (const change of [{a: 1}, {b: 1}, {a: 2}, {b: 2}]) {
        atom.reduce((state) => ({...state, ...change}))
        ticker.tick()
      }
      expect(seen).toEqual(['0,0 1', 'undefined 2', '2,1 3', '2,2 4'])
      expect(error).toHaveBeenCalledTimes(1)
      expect(prism.inPrism()).toBe(false)
      stop()
      expect(pointerToPrism(atom.pointer.a).isHot).toBe(false)
    })

    test('do not end the subscriptions to sources that were not reached', () => {
      const atom = new Atom(false)
      const unsubscribe = jest.fn()
      const subscribe = jest.fn(() => unsubscribe)
      const pr = prism(() => {
        if (val(atom.pointer)) throw new Error('oops')
        return prism.source(subscribe, () => 1)
      })
      const stop = pr.keepHot()
      atom.set(true)
      pr.getValue()
      expect(unsubscribe).not.toHaveBeenCalled()
      atom.set(false)
      expect(pr.getValue()).toBe(1)
      expect(subscribe).toHaveBeenCalledTimes(1)
      stop()
      expect(unsubscribe).toHaveBeenCalledTimes(1)
    })

    test('do not disturb cold reads', () => {
      const atom = new Atom(0)
      const throws = prism(() => {
        throw new Error('oops ' + val(atom.pointer))
      })
      const pr = prism(() => [val(throws), val(atom.pointer)])
      expect(pr.getValue()).toEqual([undefined, 0])
      atom.set(1)
      expect(pr.getValue()).toEqual([undefined, 1])
    })
  })

  describe('a prism that nobody listens to any more', () => {
    test('lets go of its dependencies, values and hooks', () => {
      const atom = new Atom({a: {x: 1}})
      const cleanup = jest.fn()
      const below = prism(() => ({copy: val(atom.pointer.a)}))
      const pr = prism(() => {
        const count = prism.ref('count', 0)
        prism.effect('effect', () => cleanup, [])
        return [++count.current, val(below).copy.x]
      })
      const stop = pr.keepHot()
      const stopToo = pr.keepHot()
      atom.setByPointer((p) => p.a, {x: 2})
      expect(pr.getValue()).toEqual([2, 2])
      stop()
      expect(cleanup).not.toHaveBeenCalled()
      expect(pr.isHot).toBe(true)

      stopToo()
      expect(cleanup).toHaveBeenCalledTimes(1)
      expect([pr.isHot, below.isHot]).toEqual([false, false])
      expect(pointerToPrism(atom.pointer.a).isHot).toBe(false)
      for (const cold of [pr, below] as $IntentionalAny[]) {
        expect(cold._lastValue).toBe(undefined)
        expect(cold._deps).toBe(undefined)
        expect(cold._depValues).toBe(undefined)
        expect(cold._dependents).toBe(undefined)
      }

      // and starts over the next time
      atom.setByPointer((p) => p.a, {x: 3})
      const stopAgain = pr.keepHot()
      expect(pr.getValue()).toEqual([1, 3])
      stopAgain()
      expect(cleanup).toHaveBeenCalledTimes(2)
    })
  })

  describe('a cold prism', () => {
    test('is calculated once per read, however many prisms it is read by', () => {
      const atom = new Atom(1)
      let runs = 0
      let pr = prism(() => {
        runs++
        return {value: val(atom.pointer)}
      })
      for (let i = 0; i < 20; i++) {
        const below = pr
        pr = prism(() => {
          expect(val(below)).toBe(val(below))
          return val(below)
        })
      }
      const first = pr.getValue()
      expect(runs).toBe(1)
      // It doesn't remember anything afterwards
      expect(pr.getValue()).not.toBe(first)
      expect(runs).toBe(2)
    })

    test('is calculated again if an atom changed during the read', () => {
      const atom = new Atom(0)
      const below = prism(() => {
        const value = val(atom.pointer)
        if (value === 0) atom.set(1)
        return value
      })
      const pr = prism(() => [val(below), val(below)])
      expect(pr.getValue()).toEqual([0, 1])
    })

    test('is calculated again if a source changed during the read', () => {
      let external = 0
      const source = prism(() =>
        prism.source(
          () => () => {},
          () => external,
        ),
      )
      const below = prism(() => val(source) * 10)
      const pr = prism(() => {
        const before = [val(source), val(below)]
        external++
        return [...before, val(source), val(below)]
      })
      expect(pr.getValue()).toEqual([0, 0, 1, 10])
    })

    test('is calculated again if the state of a hot prism changed during the read', () => {
      let setState: (n: number) => void
      const hot = prism(() => {
        const [state, set] = prism.state('state', 0)
        setState = set
        return state
      })
      const stop = hot.keepHot()
      const below = prism(() => val(hot) * 10)
      const pr = prism(() => {
        const before = val(below)
        setState(5)
        return [before, val(below)]
      })
      expect(pr.getValue()).toEqual([0, 50])
      stop()
    })

    test('is calculated again if a listener read it before all prisms knew of a change', () => {
      const atom = new Atom({a: 0, b: 0})
      let setState: (n: number) => void
      const state = prism(() => {
        const [value, set] = prism.state('state', 0)
        setState = set
        return value
      })
      const listenerReads = () => void val(below)
      // These hear of a change before the prisms that `below` reads do
      const stops = [
        pointerToPrism(atom.pointer.a).onStale(listenerReads),
        state.onStale(listenerReads),
      ]
      const hot = prism(() => [val(atom.pointer.b), val(state)])
      stops.push(hot.keepHot())
      const below = prism(() => val(hot).join())
      const pr = prism(() => {
        const seen = [val(below)]
        atom.set({a: 1, b: 1})
        seen.push(val(below))
        setState(5)
        return [...seen, val(below)]
      })
      expect(pr.getValue()).toEqual(['0,0', '1,0', '1,5'])
      stops.forEach((stop) => stop())
    })

    test('is calculated again if a prism that it reads turned cold during the read', () => {
      let external = 0
      let listener = () => {}
      const subscribe = (fn: (value: number) => void) => {
        listener = () => fn(external)
        return () => {
          listener = () => {}
        }
      }
      const source = prism(() => prism.source(subscribe, () => external))
      const below = prism(() => val(source) * 10)
      const stop = source.keepHot()
      const pr = prism(() => {
        const before = val(below)
        stop()
        external = 1
        listener()
        return [before, val(below)]
      })
      expect(pr.getValue()).toEqual([0, 10])
    })

    test('can turn hot during a read', () => {
      const atom = new Atom(0)
      const below = prism(() => ({value: val(atom.pointer)}))
      let stop: undefined | (() => void)
      const pr = prism(() => {
        const cold = val(below)
        stop ??= below.keepHot()
        const hot = val(below)
        return [cold, hot]
      })
      const [cold, hot] = pr.getValue()
      expect(cold).toEqual(hot)
      expect(val(below)).toBe(hot)
      atom.set(1)
      expect(val(below)).toEqual({value: 1})
      stop!()
      expect((below as $IntentionalAny)._lastValue).toBe(undefined)
    })

    test('can turn hot while it is calculated', () => {
      const atom = new Atom(0)
      let stop: undefined | (() => void)
      const below: Prism<number> = prism(() => {
        stop ??= below.keepHot()
        return val(atom.pointer)
      })
      const pr = prism(() => val(below))
      expect(pr.getValue()).toBe(0)
      expect(below.isHot).toBe(true)
      expect(val(below)).toBe(0)
      atom.set(1)
      expect(val(below)).toBe(1)
      stop!()
    })
  })
})
