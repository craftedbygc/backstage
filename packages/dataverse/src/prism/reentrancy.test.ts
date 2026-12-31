import Atom from '../Atom'
import Ticker from '../Ticker'
import {pointerToPrism} from '../pointerToPrism'
import {val} from '../val'
import prism from './prism'
import type {Prism} from './Interface'
import type {VoidFn} from '../types'

const voidFn = () => {}

/** Subscribes to `pr`, and keeps the values that the listener is called with. */
const listen = <T>(pr: Prism<T>) => {
  const ticker = new Ticker()
  const seen: T[] = []
  const stop = pr.onChange(ticker, (v) => seen.push(v), true)
  return {seen, stop, tick: () => ticker.tick(0)}
}

describe('a prism that changes what it depends on while it calculates', () => {
  test('in an effect', () => {
    const atom = new Atom(0)
    const pr = prism(() => {
      const value = val(atom.pointer)
      prism.effect('set', () => (atom.set(1), () => {}), [])
      return value
    })
    const {seen, tick} = listen(pr)
    atom.set(2)
    tick()
    atom.set(3)
    tick()
    expect(seen).toEqual([1, 2, 3])
  })

  test('through a dependency whose own value stays the same', () => {
    const source = new Atom(1)
    const copy = new Atom(1)
    const copier = prism(() => {
      copy.set(val(source.pointer))
      return 'done'
    })
    const pr = prism(() => {
      const value = val(copy.pointer)
      copier.getValue()
      return value
    })
    const {seen, tick} = listen(pr)
    for (const value of [2, 3, 4]) {
      source.set(value)
      tick()
    }
    expect(seen).toEqual([1, 2, 3, 4])
  })

  test('between two reads of it', () => {
    const atom = new Atom(0)
    const pr = prism(() => {
      const before = val(atom.pointer)
      if (before === 0) atom.set(1)
      return [before, val(atom.pointer)]
    })
    const {seen} = listen(pr)
    expect(seen).toEqual([[1, 1]])
  })

  test('is left alone if it never stops', () => {
    const atom = new Atom(0)
    let runs = 0
    const pr = prism(() => {
      runs++
      const value = val(atom.pointer)
      if (value < 1000) atom.set(value + 1)
      return value
    })
    const {seen, tick} = listen(pr)
    expect(runs).toBeLessThan(10)
    // and still hears about the next change
    atom.set(2000)
    tick()
    expect(seen[seen.length - 1]).toBe(2000)
  })
})

describe('subscriptions that change while a prism calculates', () => {
  test('the last one ends', () => {
    const atom = new Atom(0)
    const other = new Atom('a')
    let stop: VoidFn | undefined
    let effects = 0
    const pr = prism(() => {
      const value = val(atom.pointer)
      if (value === 1 && pr.isHot) {
        stop!()
        prism.effect('late', () => (effects++, () => effects--), [])
      }
      return value + val(other.pointer)
    })
    const first = listen(pr)
    stop = first.stop
    atom.set(1)
    first.tick()
    expect(pr.isHot).toBe(false)
    expect(effects).toBe(0)
    // It isn't stuck on its last value
    atom.set(2)
    expect(pr.getValue()).toBe('2a')

    const second = listen(pr)
    other.set('b')
    second.tick()
    atom.set(3)
    second.tick()
    expect(second.seen).toEqual(['2a', '2b', '3b'])
  })

  test('the last one ends while a dependency calculates', () => {
    const atom = new Atom(0)
    let stop: VoidFn | undefined
    const dependency = prism(() => {
      const value = val(atom.pointer)
      if (value === 1) stop!()
      return value
    })
    const pr = prism(() => dependency.getValue() * 10)
    stop = pr.keepHot()
    atom.set(1)
    expect(pr.getValue()).toBe(10)
    expect([pr.isHot, dependency.isHot]).toEqual([false, false])
    atom.set(2)
    expect(pr.getValue()).toBe(20)
  })

  test('one starts while the prism lets go of its dependencies', () => {
    const atom = new Atom(0)
    let stop: VoidFn | undefined
    const restarts = prism(() => {
      prism.effect('restart', () => () => (stop = pr.keepHot()), [])
    })
    const pr: Prism<number> = prism(() => {
      if (!stop) restarts.getValue()
      return val(atom.pointer)
    })
    const first = listen(pr)
    stop = voidFn
    first.stop()
    expect(pr.isHot).toBe(true)
    atom.set(1)
    expect(pr.getValue()).toBe(1)
    stop()
    expect(pointerToPrism(atom.pointer).isHot).toBe(false)
  })

  test('one comes and goes during the first calculation', () => {
    const atom = new Atom(0)
    let isFirst = true
    const pr: Prism<number> = prism(() => {
      if (isFirst) {
        isFirst = false
        pr.keepHot()()
      }
      return val(atom.pointer)
    })
    const {seen, tick} = listen(pr)
    atom.set(1)
    tick()
    expect(seen).toEqual([0, 1])
  })
})

describe('a prism that is read while it calculates', () => {
  let error: jest.SpyInstance
  beforeEach(() => {
    error = jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => error.mockRestore())

  test.each([true, false])('by itself, logs one error (hot: %s)', (isHot) => {
    const doesLoop = new Atom(0)
    const pr: Prism<number> = prism(() =>
      val(doesLoop.pointer) ? pr.getValue() + 1 : 0,
    )
    const stop = isHot ? pr.keepHot() : undefined
    doesLoop.set(1)
    pr.getValue()
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0][0].message).toMatch('depends on its own value')

    // and recovers
    doesLoop.set(0)
    expect(pr.getValue()).toBe(0)
    stop?.()
    expect(pr.isHot).toBe(false)
  })

  test('by the listener of an atom that it sets', () => {
    const source = new Atom(0)
    const copy = new Atom(0)
    const pr = prism(() => {
      const value = val(source.pointer)
      copy.set(value)
      return 'value ' + value
    })
    pr.keepHot()
    const seen: string[] = []
    prism(() => val(copy.pointer)).onStale(() => seen.push(pr.getValue()))
    source.set(1)
    expect(pr.getValue()).toBe('value 1')
    expect(seen).toEqual(['value 1'])
    expect(error).not.toHaveBeenCalled()
  })

  test('by a listener that a dependency calls', () => {
    const source = new Atom(0)
    const copy = new Atom(0)
    const copier = prism(() => {
      const value = val(source.pointer)
      copy.set(value)
      return value
    })
    const pr = prism(() => copier.getValue() + 100)
    const {seen, tick} = listen(pr)
    const seenByListener: number[] = []
    prism(() => val(copy.pointer)).onStale(() =>
      seenByListener.push(pr.getValue()),
    )
    source.set(1)
    // This makes `pr` ask `copier` whether it changed, which leads to the listener
    tick()
    expect(seenByListener).toEqual([101])
    source.set(2)
    tick()
    expect(seen).toEqual([100, 101, 102])
    expect(error).not.toHaveBeenCalled()
  })

  test('with other dependencies than the first time', () => {
    const a = new Atom(0)
    const b = new Atom(0)
    const usesB = new Atom(false)
    const trigger = new Atom(0)
    const switcher = prism(() => {
      if (val(trigger.pointer) === 1) usesB.set(true)
      return 0
    })
    const pr = prism(
      () =>
        (val(usesB.pointer) ? 'b' + val(b.pointer) : 'a' + val(a.pointer)) +
        val(switcher),
    )
    const {seen, tick} = listen(pr)
    prism(() => val(usesB.pointer)).onStale(() => pr.getValue())
    trigger.set(1)
    tick()
    b.set(1)
    tick()
    a.set(1)
    tick()
    b.set(2)
    tick()
    expect(seen).toEqual(['a00', 'b00', 'b10', 'b20'])
  })

  test('compares with what it read the last time, not in the calculation it interrupted', () => {
    const b = new Atom(5)
    const usesB = new Atom(false)
    const trigger = new Atom(0)
    const switcher = prism(() => {
      if (val(trigger.pointer) === 1) usesB.set(true)
      return 0
    })
    // `b` and `switcher` are both the third thing it reads
    const pr = prism(
      () =>
        val(trigger.pointer) +
        (val(usesB.pointer) ? ' b' + val(b.pointer) : ' -' + val(switcher)),
    )
    pr.keepHot()
    prism(() => val(usesB.pointer)).onStale(() => pr.getValue())
    trigger.set(1)
    expect(pr.getValue()).toBe('1 b5')
    b.set(0)
    expect(pr.getValue()).toBe('1 b0')
  })

  test('by an effect that it runs, runs that effect once', () => {
    const atom = new Atom(1)
    let running = 0
    let runs = 0
    const pr: Prism<number> = prism(() => {
      prism.effect(
        'read',
        () => {
          runs++
          running++
          outer.getValue()
          return () => running--
        },
        [],
      )
      return val(atom.pointer)
    })
    const outer = prism(() => pr.getValue() * 10)
    const {seen, stop, tick} = listen(outer)
    expect([runs, running]).toEqual([1, 1])
    atom.set(2)
    tick()
    expect(seen).toEqual([10, 20])
    stop()
    expect([runs, running]).toEqual([1, 0])
    expect(error).not.toHaveBeenCalled()
  })

  test('by a source that it subscribes to, subscribes once', () => {
    let subscriptions = 0
    let calls = 0
    const subscribe = () => {
      calls++
      subscriptions++
      pr.getValue()
      return () => subscriptions--
    }
    const pr: Prism<number> = prism(() => prism.source(subscribe, () => 1))
    const {seen, stop} = listen(pr)
    expect(seen).toEqual([1])
    expect([calls, subscriptions]).toEqual([1, 1])
    stop()
    expect(subscriptions).toBe(0)
    expect(error).not.toHaveBeenCalled()
  })

  test('by a source that it no longer uses once it is subscribed to', () => {
    const usesSource = new Atom(true)
    let subscriptions = 0
    const subscribe = () => {
      subscriptions++
      usesSource.set(false)
      pr.getValue()
      return () => subscriptions--
    }
    const pr: Prism<number> = prism(() =>
      val(usesSource.pointer) ? prism.source(subscribe, () => 1) : 0,
    )
    const stop = pr.keepHot()
    expect(pr.getValue()).toBe(0)
    expect(subscriptions).toBe(0)
    stop()
  })

  test('does not depend on what the calculation it interrupted reads afterwards', () => {
    const source = new Atom(0)
    const copy = new Atom(0)
    const afterwards = prism(() => 0)
    const pr = prism(() => {
      const value = val(source.pointer)
      if (value === 1 && copy.get() === 0) {
        copy.set(1)
        return val(afterwards)
      }
      return value
    })
    pr.keepHot()
    prism(() => val(copy.pointer)).onStale(() => pr.getValue())
    source.set(1)
    expect(pr.getValue()).toBe(1)
    expect(afterwards.isHot).toBe(false)
  })
})

describe('listeners that are called while a prism calculates', () => {
  test("don't make it depend on what they read", () => {
    const source = new Atom(0)
    const copy = new Atom(0)
    const unrelated = new Atom(0)
    let runs = 0
    const pr = prism(() => {
      runs++
      const value = val(source.pointer)
      copy.set(value)
      return value
    })
    pr.keepHot()
    prism(() => val(copy.pointer)).onStale(() => val(unrelated.pointer))
    source.set(1)
    pr.getValue()
    expect(runs).toBe(2)
    unrelated.set(1)
    pr.getValue()
    expect(runs).toBe(2)
  })

  test.each<[string, (cleanup: VoidFn) => void]>([
    ['an effect', (cleanup) => prism.effect('e', () => cleanup, [])],
    ['a source', (cleanup) => prism.source(() => cleanup, voidFn)],
  ])('nor does what the cleanup of %s reads', (_, use) => {
    const isUsed = new Atom(true)
    const unrelated = new Atom(0)
    const cleanup = jest.fn(() => void val(unrelated.pointer))
    const dependency = prism(() => use(cleanup))
    const middle = prism(() => {
      if (val(isUsed.pointer)) dependency.getValue()
    })
    let runs = 0
    const pr = prism(() => {
      runs++
      val(isUsed.pointer)
      middle.getValue()
    })
    pr.keepHot()
    isUsed.set(false)
    pr.getValue()
    expect(cleanup).toHaveBeenCalledTimes(1)
    unrelated.set(1)
    pr.getValue()
    expect(runs).toBe(2)
  })

  test.each([0, 1])(
    'tell the ones that subscribe meanwhile, even if the value was read since (and %s others)',
    (others) => {
      const atom = new Atom(0)
      const pr = prism(() => val(atom.pointer))
      const ticker = new Ticker()
      const seen: number[] = []
      const stop = pr.onStale(() => {
        pr.onChange(ticker, (v) => seen.push(v))
        pr.getValue()
        stop()
      })
      for (let i = 0; i < others; i++) pr.keepHot()
      atom.set(1)
      ticker.tick(0)
      expect(seen).toEqual([1])
    },
  )

  test('hear about a change if they subscribe because of it', () => {
    const atom = new Atom(0)
    const pr = prism(() => val(atom.pointer))
    const ticker = new Ticker()
    const seen: number[] = []
    let isFirst = true
    pr.onStale(() => {
      if (isFirst) pr.onChange(ticker, (v) => seen.push(v))
      isFirst = false
    })
    atom.set(1)
    ticker.tick(0)
    atom.set(2)
    ticker.tick(1)
    expect(seen).toEqual([1, 2])
  })

  test('are called by an effect that is cleaned up, and read the prism again', () => {
    const usesDependency = new Atom(true)
    const cleanedUp = new Atom(0)
    const atom = new Atom(1)
    const dependency = prism(() => {
      prism.effect('count', () => () => cleanedUp.reduce((n) => n + 1), [])
      return val(atom.pointer)
    })
    const pr = prism(() =>
      // It's used again after it was cleaned up once
      val(usesDependency.pointer) || cleanedUp.get() === 1
        ? dependency.getValue()
        : 0,
    )
    const {seen, tick} = listen(pr)
    prism(() => val(cleanedUp.pointer)).onStale(() => pr.getValue())
    usesDependency.set(false)
    tick()
    atom.set(2)
    tick()
    expect(pr.getValue()).toBe(2)
    expect(seen[seen.length - 1]).toBe(2)
  })

  test('can restart the prism that is dropping a dependency', () => {
    const mode = new Atom('all')
    const atom = new Atom({a: 0, b: 0})
    let stop: VoidFn | undefined
    const last = prism(() => {
      const restart = () => {
        stop!()
        mode.set('b')
        stop = pr.keepHot()
      }
      prism.effect('restart', () => restart, [])
      return 0
    })
    const pr: Prism<unknown[]> = prism(() => {
      switch (val(mode.pointer)) {
        case 'all':
          return [val(atom.pointer.a), val(atom.pointer.b), val(last)]
        case 'b':
          return [val(atom.pointer.b)]
        default:
          return []
      }
    })
    stop = pr.keepHot()
    mode.set('none')
    expect(pr.getValue()).toEqual([0])
    atom.setByPointer((p) => p.b, 1)
    expect(pr.getValue()).toEqual([1])
    stop()
  })
})
