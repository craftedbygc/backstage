/**
 * Checks dataverse's prisms against a from-scratch evaluation: random graphs of
 * pure prisms over one atom, whose dependencies change with the values, read and
 * subscribed and unsubscribed at random. Afterwards no prism may still be hot.
 *
 *   node devEnv/bench/graph.mjs [checkout] [seeds]
 *
 * Exits with 1 if anything is wrong.
 */
import {createRequire} from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {buildBundle, defaultRoot} from './buildBundle.mjs'

const [root = defaultRoot, seeds = '300'] = process.argv.slice(2)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-graph-'))
const outfile = path.join(dir, 'bundle.cjs')
await buildBundle({root: path.resolve(root), outfile})
const {Atom, prism, val, Ticker} = createRequire(import.meta.url)(
  outfile,
).dataverse

/** Values in the atom, and prisms over them and over each other. */
const VALUES = 6
const PRISMS = 14

const wrong = {reads: 0, listeners: 0, stillHot: 0, atomStillSubscribed: 0}
let steps = 0

for (let seed = 1; seed <= Number(seeds); seed++) {
  // Every random() call counts: moving one changes all that comes after it
  let s = seed * 7919
  const random = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  const int = (n) => Math.floor(random() * n)

  const atom = new Atom({v: Array.from({length: VALUES}, () => int(5))})

  // A node is a value of the atom (below VALUES) or a prism. A prism sums one of
  // two lists of earlier nodes, chosen by whether its selector is odd.
  const specs = Array.from({length: PRISMS}, (_, i) => ({
    selector: int(VALUES),
    odd: Array.from({length: 1 + int(16)}, () => int(VALUES + i)),
    even: Array.from({length: 1 + int(4)}, () => int(VALUES + i)),
    mod: 2 + int(4),
  }))
  const compute = (spec, read) => {
    let total = 0
    for (const node of read(spec.selector) % 2 ? spec.odd : spec.even) {
      total += read(node)
    }
    return total % spec.mod
  }
  const prisms = []
  const read = (node) =>
    node < VALUES ? val(atom.pointer.v[node]) : prisms[node - VALUES].getValue()
  for (const spec of specs) prisms.push(prism(() => compute(spec, read)))

  /** What a node should be, from the atom's current value alone. */
  const truth = (node) => {
    const memo = new Map()
    const evaluate = (n) => {
      if (n < VALUES) return atom.get().v[n]
      if (!memo.has(n)) memo.set(n, compute(specs[n - VALUES], evaluate))
      return memo.get(n)
    }
    return evaluate(node)
  }

  const ticker = new Ticker()
  const subscriptions = []
  const unsubscribe = () =>
    subscriptions.splice(int(subscriptions.length), 1)[0].stop()

  for (let step = 0; step < 80; step++) {
    steps++
    const action = int(6)
    if (action === 0) {
      const i = int(PRISMS)
      const subscription = {i, last: undefined}
      subscription.stop = prisms[i].onChange(
        ticker,
        (value) => {
          subscription.last = value
          // Sometimes another one goes away while the listeners are called
          if (random() < 0.05 && subscriptions.length > 1) unsubscribe()
        },
        true,
      )
      subscriptions.push(subscription)
    } else if (action === 1 && subscriptions.length) {
      unsubscribe()
    } else if (action === 2) {
      const i = int(PRISMS)
      if (prisms[i].getValue() !== truth(VALUES + i)) wrong.reads++
    } else {
      const v = [...atom.get().v]
      for (let n = 0; n <= int(3); n++) v[int(VALUES)] = int(5)
      if (random() < 0.5) atom.set({v})
      else atom.setByPointer((p) => p.v[int(VALUES)], int(5))
    }
    if (random() < 0.6) {
      ticker.tick(step)
      for (const {i, last} of subscriptions) {
        if (last !== truth(VALUES + i)) wrong.listeners++
      }
    }
  }
  for (const {stop} of subscriptions) stop()
  if (prisms.some((p) => p.isHot)) wrong.stillHot++
  if (atom._rootScope.children?.size) wrong.atomStillSubscribed++
}

fs.rmSync(dir, {recursive: true})
console.log(
  `${seeds} graphs, ${steps} steps; wrong: ${Object.entries(wrong)
    .map(([what, n]) => `${what} ${n}`)
    .join(', ')}`,
)
process.exit(Object.values(wrong).some(Boolean) ? 1 : 0)
