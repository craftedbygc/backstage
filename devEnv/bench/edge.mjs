/**
 * Dataverse edge cases, one line of result each: prisms that go cold, change
 * things or throw while they are calculated, listeners that subscribe, set or
 * unsubscribe, and the shape of pointers.
 *
 *   node devEnv/bench/edge.mjs <checkout> [other checkout]
 *
 * With two checkouts, prints only the cases whose results differ.
 */
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'

const self = fileURLToPath(import.meta.url)

if (process.argv[2] === '--run') {
  run(process.argv[3])
} else {
  const {buildBundle, defaultRoot} = await import('./buildBundle.mjs')
  const roots = process.argv.slice(2)
  if (!roots.length) roots.push(defaultRoot)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-edge-'))
  const results = []
  for (const [i, root] of roots.entries()) {
    const outfile = path.join(dir, `${i}.cjs`)
    await buildBundle({root: path.resolve(root), outfile})
    // A process of its own: some cases leave dataverse in a bad state
    results.push(
      JSON.parse(
        execFileSync(process.execPath, [self, '--run', outfile], {
          encoding: 'utf8',
        }),
      ),
    )
  }
  fs.rmSync(dir, {recursive: true})
  report(roots, results)
}

function report(roots, [first, second]) {
  if (!second) {
    for (const [name, result] of Object.entries(first)) {
      console.log(name.padEnd(66), result)
    }
    return
  }
  const names = roots.map((root) => path.basename(path.resolve(root)))
  const width = Math.max(...names.map((n) => n.length))
  // How often the cycle logs depends on the depth at which the stack overflowed
  const comparable = (name, result) =>
    name === 'cycle' ? result.replace(/\d{3,} logged/, 'many logged') : result
  const different = Object.keys(first).filter(
    (k) => comparable(k, first[k]) !== comparable(k, second[k]),
  )
  for (const name of different) {
    console.log(name)
    console.log(`  ${names[0].padEnd(width)}  ${first[name]}`)
    console.log(`  ${names[1].padEnd(width)}  ${second[name]}`)
  }
  console.log(
    `${different.length} of ${Object.keys(first).length} cases differ`,
  )
}

function run(bundle) {
  const core = createRequire(import.meta.url)(bundle)
  const {Atom, prism, val, Ticker, isPointer, PointerProxy, getPointerParts} =
    core.dataverse

  let logged = 0
  console.error = console.warn = () => {
    logged++
  }
  process.on('uncaughtException', () => {})

  /** Keeps an atom of `value` in the prism that is being calculated. */
  const valToAtom = (key, value) => {
    const atom = prism.memo(key, () => new Atom(value), [])
    atom.set(value)
    return atom
  }

  const cases = {
    'goes cold during own calculation, then read cold'() {
      const a = new Atom(0)
      const ticker = new Ticker()
      let stop
      const p = prism(() => {
        const v = val(a.pointer)
        if (v === 1) stop()
        return v
      })
      stop = p.onChange(ticker, () => {}, true)
      a.set(1)
      ticker.tick(0)
      a.set(2)
      return [p.isHot, p.getValue()]
    },
    'goes cold during own calculation, then subscribed again'() {
      const a = new Atom(0)
      const b = new Atom('b0')
      const ticker = new Ticker()
      let stop
      const p = prism(() => {
        const v = val(a.pointer)
        if (v === 1) stop()
        return v + val(b.pointer)
      })
      stop = p.onChange(ticker, () => {}, true)
      a.set(1)
      ticker.tick(0)
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      a.set(2)
      ticker.tick(1)
      b.set('b1')
      ticker.tick(2)
      a.set(3)
      ticker.tick(3)
      return seen
    },
    'a dep changes after it was read, by a nested prism'() {
      const source = new Atom(0)
      const x = new Atom(0)
      const ticker = new Ticker()
      const inner = prism(() => {
        const v = val(source.pointer)
        x.set(v * 10)
        return v
      })
      inner.keepHot()
      const outer = prism(() => [val(x.pointer), val(inner)].join())
      const seen = []
      outer.onChange(ticker, (v) => seen.push(v), true)
      for (const v of [1, 2, 3]) {
        source.set(v)
        ticker.tick(v)
      }
      x.set(777)
      ticker.tick(9)
      x.set(888)
      ticker.tick(10)
      return [seen, outer.getValue()]
    },
    'a dep changes after it was read, by the prism itself'() {
      const x = new Atom(0)
      const go = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => {
        const v = val(x.pointer)
        if (val(go.pointer) === 1 && v === 0) x.set(5)
        return v
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      go.set(1)
      ticker.tick(0)
      x.set(6)
      ticker.tick(1)
      x.set(7)
      ticker.tick(2)
      return [seen, p.getValue()]
    },
    'effect sets an atom that was read'() {
      const x = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => {
        const v = val(x.pointer)
        prism.effect(
          'e',
          () => {
            x.set(1)
            return () => {}
          },
          [],
        )
        return v
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      ticker.tick(0)
      x.set(2)
      ticker.tick(1)
      x.set(3)
      ticker.tick(2)
      return [seen, p.getValue()]
    },
    'state set in effect'() {
      const ticker = new Ticker()
      const p = prism(() => {
        const [v, set] = prism.state('s', 0)
        prism.effect(
          'e',
          () => {
            set(1)
            return () => {}
          },
          [],
        )
        return v
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      ticker.tick(0)
      ticker.tick(1)
      return [seen, p.getValue()]
    },
    'throwing prism recovers'() {
      const a = new Atom(0)
      const b = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => {
        const v = val(a.pointer)
        if (v === 1) throw new Error('x')
        return v + ':' + val(b.pointer)
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      a.set(1)
      ticker.tick(0)
      b.set(5)
      ticker.tick(1)
      a.set(2)
      ticker.tick(2)
      b.set(6)
      ticker.tick(3)
      return seen
    },
    'conditional deps'() {
      const a = new Atom({on: true, x: 1, y: 2})
      const ticker = new Ticker()
      let runs = 0
      const p = prism(() => {
        runs++
        return val(a.pointer.on) ? val(a.pointer.x) : val(a.pointer.y)
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      a.setByPointer((q) => q.y, 3)
      ticker.tick(0)
      a.setByPointer((q) => q.on, false)
      ticker.tick(1)
      a.setByPointer((q) => q.x, 9)
      ticker.tick(2)
      a.setByPointer((q) => q.y, 4)
      ticker.tick(3)
      return [seen, runs]
    },
    'cold value while the atom is set in the same pass'() {
      const a = new Atom(0)
      const b = prism(() => {
        const v = val(a.pointer)
        if (v === 0) a.set(1)
        return v
      })
      return prism(() => [b.getValue(), b.getValue()].join()).getValue()
    },
    'cold diamond over external source'() {
      let external = 0
      const source = prism(() =>
        prism.source(
          () => () => {},
          () => external,
        ),
      )
      return prism(() => {
        const x = source.getValue()
        external++
        return [x, source.getValue()].join()
      }).getValue()
    },
    'unsubscribe inside a listener'() {
      const a = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => val(a.pointer))
      const seen = []
      p.onChange(ticker, (v) => {
        seen.push('1:' + v)
        if (v === 1) stopSecond()
      })
      const stopSecond = p.onChange(ticker, (v) => seen.push('2:' + v))
      a.set(1)
      ticker.tick(0)
      a.set(2)
      ticker.tick(1)
      return seen
    },
    'subscribe inside a listener'() {
      const a = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => val(a.pointer))
      const seen = []
      let once = false
      p.onChange(ticker, (v) => {
        seen.push('1:' + v)
        if (once) return
        once = true
        p.onChange(ticker, (w) => seen.push('2:' + w), true)
      })
      a.set(1)
      ticker.tick(0)
      a.set(2)
      ticker.tick(1)
      return seen
    },
    'set inside a listener'() {
      const a = new Atom(0)
      const b = new Atom(0)
      const ticker = new Ticker()
      const seen = []
      prism(() => val(b.pointer)).onChange(ticker, (v) => seen.push('b' + v))
      prism(() => val(a.pointer)).onChange(ticker, (v) => {
        seen.push('a' + v)
        b.set(v)
      })
      a.set(1)
      ticker.tick(0)
      a.set(2)
      ticker.tick(1)
      return seen
    },
    'onStale subscribing during propagation'() {
      const a = new Atom(0)
      const ticker = new Ticker()
      const p = prism(() => val(a.pointer))
      const seen = []
      let once = false
      p.onStale(() => {
        if (once) return
        once = true
        p.onChange(ticker, (v) => seen.push(v))
      })
      a.set(1)
      ticker.tick(0)
      a.set(2)
      ticker.tick(1)
      p.getValue()
      a.set(3)
      ticker.tick(2)
      return seen
    },
    'onStale reading synchronously'() {
      const a = new Atom({x: 0, y: 0})
      const x = prism(() => val(a.pointer.x))
      const y = prism(() => val(a.pointer.y))
      const both = prism(() => val(x) + ',' + val(y))
      const seen = []
      both.onStale(() => seen.push(both.getValue()))
      a.set({x: 1, y: 1})
      a.set({x: 2, y: 2})
      return [seen, both.getValue()]
    },
    'source notifying inside subscribe'() {
      let v = 0
      const ticker = new Ticker()
      const p = prism(() =>
        prism.source(
          (notify) => {
            v = 1
            notify()
            return () => {}
          },
          () => v,
        ),
      )
      const seen = []
      p.onChange(ticker, (x) => seen.push(x), true)
      ticker.tick(0)
      return seen
    },
    'scope, sub, ref, memo hot'() {
      const a = new Atom(1)
      const ticker = new Ticker()
      const p = prism(() => {
        const v = val(a.pointer)
        const ref = prism.ref('r', 0)
        ref.current++
        const memo = prism.memo('m', () => v * 100, [v > 2])
        const scoped = prism.scope('s', () => {
          const inner = prism.ref('r', 10)
          inner.current++
          return inner.current
        })
        const sub = prism.sub('u', () => val(a.pointer) + 1, [])
        return [v, ref.current, memo, scoped, sub].join()
      })
      const seen = []
      p.onChange(ticker, (x) => seen.push(x), true)
      a.set(2)
      ticker.tick(0)
      a.set(3)
      ticker.tick(1)
      return seen
    },
    'throw inside scope'() {
      return (
        prism(() => {
          const scoped = prism.scope('s', () => {
            throw 1
          })
          return String(scoped) + prism.inPrism()
        }).getValue() + prism.inPrism()
      )
    },
    'effect cleanup on cold'() {
      const log = []
      const a = new Atom(0)
      const p = prism(() => {
        const v = val(a.pointer)
        prism.effect(
          'e',
          () => {
            log.push('on' + v)
            return () => log.push('off' + v)
          },
          [v],
        )
        return v
      })
      const stop = p.keepHot()
      a.set(1)
      p.getValue()
      stop()
      p.keepHot()()
      return log
    },
    'self-subscription in calculation'() {
      const a = new Atom(0)
      const ticker = new Ticker()
      let first = true
      const p = prism(() => {
        const v = val(a.pointer)
        if (first) {
          first = false
          p.keepHot()()
        }
        return v
      })
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      a.set(1)
      ticker.tick(0)
      a.set(2)
      ticker.tick(1)
      return seen
    },
    cycle() {
      const a = new Atom(0)
      const p = prism(() => (val(a.pointer) > 0 ? p.getValue() + 1 : 0))
      p.keepHot()
      a.set(1)
      let during
      try {
        during = p.getValue()
      } catch (e) {
        during = 'threw'
      }
      a.set(0)
      let after
      try {
        after = p.getValue()
      } catch (e) {
        after = 'threw ' + e.message
      }
      return [String(during), after]
    },
    'pointer shape'() {
      const a = new Atom({x: 1})
      const p = a.pointer.x
      return [
        isPointer(p),
        isPointer({}),
        isPointer(null),
        isPointer(undefined),
        isPointer('s'),
        isPointer(() => {}),
        a.pointer.x === p,
        Object.keys(p),
        JSON.stringify(getPointerParts(p).path),
        typeof p,
      ]
    },
    'non-plain values'() {
      class C {
        constructor() {
          this.a = 1
        }
      }
      const a = new Atom({c: new C(), m: null, s: 'str'})
      const seen = []
      prism(() => val(a.pointer.c.a)).onStale(() => seen.push('c.a'))
      const before = [
        val(a.pointer.c.a),
        val(a.pointer.m.z),
        val(a.pointer.s.length),
        val(a.pointer.s[0]),
      ]
      const c = new C()
      c.a = 2
      a.setByPointer((p) => p.c, c)
      return [seen, before, val(a.pointer.c.a)]
    },
    'array index'() {
      const a = new Atom({l: [1, 2, 3]})
      const ticker = new Ticker()
      const seen = []
      prism(() => val(a.pointer.l[1])).onChange(
        ticker,
        (v) => seen.push(v),
        true,
      )
      a.setByPointer((p) => p.l[1], 5)
      ticker.tick(0)
      a.setByPointer((p) => p.l, [])
      ticker.tick(1)
      return [seen, val(a.pointer.l.length)]
    },
    'pointer proxy switches'() {
      const a = new Atom({x: 1})
      const b = new Atom({x: 2})
      const ticker = new Ticker()
      const proxy = new PointerProxy(a.pointer)
      const seen = []
      prism(() => val(proxy.pointer.x)).onChange(
        ticker,
        (v) => seen.push(v),
        true,
      )
      proxy.setPointer(b.pointer)
      ticker.tick(0)
      a.setByPointer((p) => p.x, 9)
      ticker.tick(1)
      b.setByPointer((p) => p.x, 3)
      ticker.tick(2)
      return [seen, val(proxy.pointer.x)]
    },
    'onChange not immediate, unchanged'() {
      const a = new Atom({x: 1})
      const ticker = new Ticker()
      const seen = []
      prism(() => val(a.pointer.x)).onChange(ticker, (v) => seen.push(v))
      a.set({x: 1})
      ticker.tick(0)
      a.set({x: 1, y: 2})
      ticker.tick(1)
      return seen
    },
    'many deps, order shuffled'() {
      const n = 40
      const a = new Atom(
        Object.fromEntries(Array.from({length: n}, (_, i) => ['k' + i, i])),
      )
      const order = new Atom(0)
      const ticker = new Ticker()
      const join = (shift, get) => {
        let joined = ''
        for (let i = 0; i < n - (shift % 7); i++) {
          joined += get('k' + ((i * (shift + 1) * 3 + shift) % n)) + ' '
        }
        return joined
      }
      const p = prism(() =>
        join(val(order.pointer), (key) => val(a.pointer[key])),
      )
      const seen = []
      p.onChange(ticker, (v) => seen.push(v), true)
      let mismatches = 0
      for (let i = 1; i < 200; i++) {
        if (i % 3 === 0) order.set(i)
        a.setByPointer((q) => q['k' + ((i * 13) % n)], i * 100)
        ticker.tick(i)
        const values = a.get()
        const expected = join(order.get(), (key) => values[key])
        if (p.getValue() !== expected || seen.at(-1) !== expected) mismatches++
      }
      return ['mismatches', mismatches]
    },

    // A prism that returns the same pointer, to an atom it keeps (as `valToAtom`)
    'valToAtom: reader reads the pointer, then a dependent of it'() {
      const source = new Atom({w: 1, h: 1})
      const ticker = new Ticker()
      const layout = prism(
        () =>
          valToAtom('final', {
            w: val(source.pointer.w),
            h: val(source.pointer.h),
          }).pointer,
      )
      layout.keepHot()
      const p = layout.getValue()
      const area = prism(() => {
        const l = val(layout)
        return val(l.w) * val(l.h)
      })
      const reader = prism(() => val(p.w) + '|' + val(area))
      const seen = []
      reader.onChange(ticker, (v) => seen.push(v), true)
      for (const i of [2, 3, 4]) {
        source.set({w: i, h: i})
        ticker.tick(i)
      }
      source.set({w: 4, h: 9})
      ticker.tick(9)
      source.set({w: 7, h: 9})
      ticker.tick(10)
      return seen
    },
    'valToAtom: reader reads the prism returning the same pointer last'() {
      const source = new Atom(1)
      const ticker = new Ticker()
      const layout = prism(
        () => valToAtom('final', {w: val(source.pointer)}).pointer,
      )
      layout.keepHot()
      const p = layout.getValue()
      const reader = prism(() => {
        const w = val(p.w)
        val(layout)
        return w
      })
      const seen = []
      reader.onChange(ticker, (v) => seen.push(v), true)
      for (const i of [2, 3, 4, 5]) {
        source.set(i)
        ticker.tick(i)
      }
      return [seen, reader.getValue()]
    },
    'valToAtom: only the reader keeps the layout hot'() {
      const source = new Atom(1)
      const ticker = new Ticker()
      const layout = prism(
        () => valToAtom('final', {w: val(source.pointer)}).pointer,
      )
      const stop = layout.keepHot()
      const p = layout.getValue()
      const other = prism(() => val(val(layout).w) * 2)
      const reader = prism(() => val(p.w) + '|' + val(other))
      const seen = []
      reader.onChange(ticker, (v) => seen.push(v), true)
      stop()
      for (const i of [2, 3, 4, 5]) {
        source.set(i)
        ticker.tick(i)
      }
      return [seen, reader.getValue()]
    },
    'valToAtom: listener of p.w alone while others force the layout'() {
      const source = new Atom(1)
      const ticker = new Ticker()
      const layout = prism(
        () => valToAtom('final', {w: val(source.pointer)}).pointer,
      )
      layout.keepHot()
      const p = layout.getValue()
      const seen = []
      prism(() => val(p.w)).onChange(ticker, (v) => seen.push(v), true)
      prism(() => {
        val(layout)
        return {}
      }).onChange(ticker, () => {}, true)
      for (const i of [2, 3, 4]) {
        source.set(i)
        ticker.tick(i)
      }
      return seen
    },
  }

  const results = {}
  for (const [name, edgeCase] of Object.entries(cases)) {
    logged = 0
    let result
    try {
      result = JSON.stringify(edgeCase())
    } catch (e) {
      result = 'THREW ' + String(e.message).split('\n')[0]
    }
    results[name] = result + (logged ? ` (${logged} logged)` : '')
  }
  process.stdout.write(JSON.stringify(results), () => process.exit())
}
