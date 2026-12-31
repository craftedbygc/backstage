/**
 * Checks dataverse's prisms against a from-scratch evaluation: random graphs of
 * prisms over one atom, whose dependencies change with the values, read and
 * subscribed and unsubscribed at random. Afterwards no prism may still be hot.
 *
 *   node devEnv/bench/graph.mjs [checkout] [seeds]
 *
 * Every seed runs twice. The second time, prisms also do what they shouldn't
 * while they calculate: set the atom, throw, and end subscriptions, with
 * listeners that read other prisms at once. Versions before the rewrite of
 * dataverse don't pass that.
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
fs.rmSync(dir, {recursive: true})

/** Values in the atom, and prisms over them and over each other. */
const VALUES = 6
const PRISMS = 14
const noop = () => {}
/** Values that prisms set, in impure graphs. */
const OUTPUTS = 4

let steps = 0
let isWrong = false
for (const isImpure of [false, true]) {
  const wrong = {
    reads: 0,
    listeners: 0,
    errors: 0,
    stillHot: 0,
    atomStillSubscribed: 0,
    effectsNotCleanedUp: 0,
  }
  /** The first seed with each problem. */
  const seedOf = {}
  for (let seed = 1; seed <= Number(seeds); seed++) {
    runSeed(seed, isImpure, (what) => {
      wrong[what]++
      seedOf[what] ??= seed
    })
  }
  const total = Object.values(wrong).reduce((a, b) => a + b)
  if (total > 0) isWrong = true
  console.log(
    `${seeds} ${isImpure ? 'impure' : 'pure'} graphs, ${steps} steps; wrong: ${
      total === 0
        ? 0
        : Object.keys(seedOf)
            .map((what) => `${what} ${wrong[what]} (seed ${seedOf[what]})`)
            .join(', ')
    }`,
  )
  steps = 0
}
process.exit(isWrong ? 1 : 0)

function runSeed(seed, isImpure, report) {
  // Every random() call counts: moving one changes all that comes after it
  let s = seed * 7919
  const random = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  const int = (n) => Math.floor(random() * n)

  const atom = new Atom({
    v: Array.from({length: VALUES}, () => int(5)),
    outputs: Array(OUTPUTS).fill(0),
  })

  // A node is a value of the atom (below VALUES) or a prism. A prism sums one of
  // two lists of earlier nodes, chosen by whether its selector is odd.
  const specs = Array.from({length: PRISMS}, (_, i) => ({
    selector: int(VALUES),
    odd: Array.from({length: 1 + int(16)}, () => int(VALUES + i)),
    even: Array.from({length: 1 + int(4)}, () => int(VALUES + i)),
    mod: 2 + int(4),
  }))
  if (isImpure) makeImpure(specs, random, int)

  const compute = (spec, read) => {
    let total = 0
    for (const node of read(spec.selector) % 2 ? spec.odd : spec.even) {
      total += read(node)
    }
    if (spec.input !== undefined) total += read(`output ${spec.input}`)
    return total % spec.mod
  }

  const prisms = []
  const subscriptions = []
  const unsubscribe = () =>
    subscriptions.splice(int(subscriptions.length), 1)[0].stop()

  const read = (node) => {
    if (typeof node === 'string') return val(atom.pointer.outputs[node.at(-1)])
    if (node < VALUES) return val(atom.pointer.v[node])
    return prisms[node - VALUES].getValue() ?? 0
  }
  /** Whether prisms may end subscriptions, which would change what is checked. */
  let mayUnsubscribe = false
  let effects = 0
  const impureCompute = (spec, i) => {
    // It may turn cold before it's done
    const {isHot} = prisms[i]
    const value = compute(spec, read)
    if (isHot) prism.effect('count', () => (effects++, () => effects--))
    if (spec.output !== undefined) {
      const set = () => {
        if (atom.get().outputs[spec.output] !== value) {
          atom.setByPointer((p) => p.outputs[spec.output], value)
        }
      }
      if (isHot && spec.setsInEffect) prism.effect('set', () => (set(), noop))
      else set()
    }
    if (mayUnsubscribe && subscriptions.length && random() < 0.02) unsubscribe()
    if (value === spec.throwsAt) throw new Error('Expected')
    return value
  }
  for (const [i, spec] of specs.entries()) {
    prisms.push(
      prism(() => (isImpure ? impureCompute(spec, i) : compute(spec, read))),
    )
  }

  /** What a node should be, from the atom's current value alone. */
  const truth = (node) => {
    const memo = new Map()
    const evaluate = (n) => {
      if (typeof n === 'string') return atom.get().outputs[n.at(-1)]
      if (n < VALUES) return atom.get().v[n]
      if (!memo.has(n)) {
        const spec = specs[n - VALUES]
        const value = compute(spec, (m) => evaluate(m) ?? 0)
        memo.set(n, value === spec.throwsAt ? undefined : value)
      }
      return memo.get(n)
    }
    return evaluate(node)
  }

  const {error: consoleError} = console
  console.error = (error) => {
    if (error?.message !== 'Expected') report('errors')
  }
  const ticker = new Ticker()
  let depth = 0

  for (let step = 0; step < 80; step++) {
    steps++
    mayUnsubscribe = true
    const action = int(isImpure ? 7 : 6)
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
      const value = prisms[i].getValue()
      // A cold prism has read the outputs of others once, whether or not they were up to date
      if (!isImpure || prisms[i].isHot) {
        if (value !== truth(VALUES + i)) report('reads')
      }
    } else if (action === 6) {
      const i = int(PRISMS)
      const other = int(PRISMS)
      const stop = prisms[i].onStale(() => {
        if (++depth < 10) prisms[other].getValue()
        if (depth < 10 && random() < 0.5) prisms[i].getValue()
        depth--
      })
      subscriptions.push({stop})
    } else {
      const v = [...atom.get().v]
      for (let n = 0; n <= int(3); n++) v[int(VALUES)] = int(5)
      if (random() < 0.5) atom.set({...atom.get(), v})
      else atom.setByPointer((p) => p.v[int(VALUES)], int(5))
    }
    if (random() < 0.6) {
      ticker.tick(step)
      mayUnsubscribe = false
      if (isImpure) ticker.tick(step)
      for (const {i, last} of subscriptions) {
        if (i !== undefined && last !== truth(VALUES + i)) report('listeners')
      }
    }
  }
  for (const {stop} of subscriptions) stop()
  if (prisms.some((p) => p.isHot)) report('stillHot')
  if (atom._rootScope.children?.size) report('atomStillSubscribed')
  if (effects !== 0) report('effectsNotCleanedUp')
  console.error = consoleError
}

/** Lets some prisms set an output that others read, without going in circles, and some throw. */
function makeImpure(specs, random, int) {
  const writers = []
  /** The outputs that a node depends on, directly or not. */
  const inputsOf = (node, found = new Set()) => {
    if (node < VALUES) return found
    const {odd, even, input} = specs[node - VALUES]
    for (const n of [...odd, ...even]) inputsOf(n, found)
    if (input !== undefined && !found.has(input)) {
      found.add(input)
      if (writers[input] !== undefined) inputsOf(writers[input], found)
    }
    return found
  }
  for (const [i, spec] of specs.entries()) {
    // Fewer of them, as finding out what a node depends on takes long otherwise
    spec.odd.length = Math.min(spec.odd.length, 3)
    if (random() < 0.3) spec.throwsAt = int(5)
    if (random() < 0.4) spec.input = int(OUTPUTS)
    const output = int(OUTPUTS)
    if (random() < 0.4 && writers[output] === undefined) {
      writers[output] = VALUES + i
      spec.output = output
      spec.setsInEffect = random() < 0.5
    }
  }
  for (const [output, writer] of writers.entries()) {
    if (writer === undefined || !inputsOf(writer).has(output)) continue
    specs[writer - VALUES].output = undefined
  }
}
