/**
 * Checks that two checkouts give the same values: runs the same random steps on
 * both (edits of every layer and of the state, shared objects, sheet props,
 * sequence variants, clips, detaching, unloading, reconfiguring, instances,
 * images, transient props) and compares what each step reads and what the
 * listeners are called with.
 *
 *   node devEnv/bench/fuzz.mjs <other checkout> [seeds] [steps]
 *
 * `steps` is a comma-separated list of the names in `actions` below, to run only
 * those while narrowing a difference down. Exits with 1 if values differ.
 *
 * It also counts, per kind of step, the redundant callbacks: those with the same
 * arguments as the one before. These don't fail the run.
 */
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'

const self = fileURLToPath(import.meta.url)

/** The parts of a log entry that have to be the same in both. */
const parts = ['read', 'all', 'x', 'calls', 'mutated']

if (process.argv[2] === '--run') {
  run(process.argv[3], Number(process.argv[4]), process.argv[5])
} else {
  const {buildBundle, defaultRoot} = await import('./buildBundle.mjs')
  const [other, seeds = '60', steps = ''] = process.argv.slice(2)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-fuzz-'))
  const logs = []
  for (const [i, root] of [other, defaultRoot].entries()) {
    const outfile = path.join(dir, `${i}.cjs`)
    await buildBundle({root: path.resolve(root), outfile})
    logs.push(
      JSON.parse(
        execFileSync(process.execPath, [self, '--run', outfile, seeds, steps], {
          encoding: 'utf8',
          maxBuffer: 1 << 30,
        }),
      ),
    )
  }
  fs.rmSync(dir, {recursive: true})
  report(...logs)
}

/** The largest difference between two numbers in them. Infinity if they aren't alike. */
function compare(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b)
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    let largest = 0
    for (const k of keys) largest = Math.max(largest, compare(a[k], b[k]))
    return largest
  }
  return a === b ? 0 : Infinity
}

function report(other, mine) {
  /** "<part> after <step>" → [how often, the first time] */
  const differences = {}
  const count = (kind, i) => (differences[kind] ??= [0, i])[0]++
  let largest = 0
  let printed = 0
  for (let i = 0; i < Math.max(other.length, mine.length); i++) {
    const a = other[i]
    const b = mine[i]
    for (const part of parts) {
      const distance = compare(a?.[part], b?.[part])
      // The solver of the eases is only accurate to 1e-6 of the time between keyframes
      if (Number.isFinite(distance) && distance <= 2e-3) {
        largest = Math.max(largest, distance)
        continue
      }
      const kind = `${part} after ${a?.what}`
      count(kind, i)
      if (part === 'calls') {
        const more = (b?.calls.length ?? 0) - (a?.calls.length ?? 0)
        const which =
          more < 0 ? 'fewer in this' : more > 0 ? 'MORE in this' : 'same count'
        count(`${kind}, ${which}`, i)
      }
      if (printed++ < 5) {
        console.log(
          `${kind}, step #${i}\n  other ${JSON.stringify(a?.[part])}\n  this  ${JSON.stringify(b?.[part])}`,
        )
      }
    }
  }

  const redundant = {}
  for (let i = 0; i < other.length; i++) {
    const total = (redundant[other[i].what] ??= [0, 0])
    total[0] += other[i].redundant
    total[1] += mine[i]?.redundant ?? 0
  }
  console.log('redundant callbacks [other, this] by step:')
  for (const [what, [a, b]] of Object.entries(redundant)) {
    if (a || b) console.log(`  ${what.padEnd(20)}${a}, ${b}`)
  }
  const kinds = Object.entries(differences)
  for (const [kind, [times, first]] of kinds) {
    console.log(`different: ${kind} (${times}x, first at step #${first})`)
  }
  console.log(
    `${other.length} and ${mine.length} steps, ${kinds.length ? 'VALUES DIFFER' : 'no differences'}; largest difference allowed through: ${largest}`,
  )
  process.exitCode = kinds.length || other.length !== mine.length ? 1 : 0
}

function run(bundle, seeds, only) {
  // Both have to make the same ids, and nothing may depend on the clock
  const core = createRequire(import.meta.url)(bundle)
  const {types, dataverse, privateAPI} = core
  const {val} = dataverse
  const log = []
  // Some steps are meant to be refused
  console.warn = () => {}
  console.error = () => {}

  for (let seed = 1; seed <= seeds; seed++) {
    // Every random() call counts: moving one changes all that comes after it
    let s = seed * 7919
    const random = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff
      return s / 0x7fffffff
    }
    const int = (n) => Math.floor(random() * n)
    const pick = (list) => list[int(list.length)]
    const number = () => Math.round((random() * 20 - 10) * 100) / 100
    const color = () => ({r: random(), g: random(), b: random(), a: random()})
    const image = () =>
      pick([
        {type: 'image', id: 'http://a/x.png'},
        {type: 'image', id: 'http://a/y.png'},
      ])

    const props = [
      [['x'], number],
      [['position', 'x'], number],
      [['position', 'y'], number],
      [['position', 'z'], number],
      [['deep', 'a', 'b'], number],
      [['color'], color],
      [['label'], () => pick(['a', 'b', 'c'])],
      [['isOn'], () => random() > 0.5],
      [['text'], () => pick(['hi', 'yo', ''])],
      [['img'], image],
      [['tmp'], number],
    ]
    const sequenceable = props.filter(([p]) => p[0] !== 'tmp' && p[0] !== 'img')

    const nested = (entries) => {
      const map = {}
      for (const [p, value] of entries) {
        let at = map
        for (const key of p.slice(0, -1)) at = at[key] ??= {}
        at[p.at(-1)] = value
      }
      return map
    }
    /** Values of some of the props. */
    const some = (share = 0.4) =>
      nested(
        props.filter(() => random() < share).map(([p, make]) => [p, make()]),
      )

    let lastId = 0
    const keyframes = (make) => {
      let position = random() * 2
      return Array.from({length: 1 + int(4)}, () => ({
        id: 'k' + lastId++,
        position: (position += 0.2 + random() * 2),
        connectedRight: random() > 0.2,
        handles: pick([
          [0.5, 1, 0.5, 0],
          [0.5, 0.5, 0.5, 0.5],
          [0.2, 0.9, 0.7, 0.1],
        ]),
        type: random() > 0.8 ? 'hold' : 'bezier',
        value: make(),
      }))
    }
    const tracks = () => {
      const result = {trackData: {}, trackIdByPropPath: {}}
      for (const [p, make] of sequenceable) {
        if (random() < 0.5) continue
        const id = 't' + p.join('_')
        result.trackIdByPropPath[JSON.stringify(p)] = id
        result.trackData[id] = {
          type: 'BasicKeyframedTrack',
          __debugName: id,
          keyframes: keyframes(make),
        }
      }
      return result
    }

    /** The key of `sheet.props()` in the state. */
    const sheetProps = '__backstage_sheet_props__'
    const keys = ['one', 'two', 'three', sheetProps]
    const clip = () => ({
      type: 'SequenceClipTrack',
      source: {
        sheetId: pick(['Page', 'Other']),
        objectKey: pick(keys),
        variant: 'default',
      },
      start: random() * 4,
      duration: 1 + random() * 5,
      mode: pick(['replace', 'add']),
    })
    const maybeClip = (t) => {
      if (random() < 0.35) t.trackData['clip' + int(3)] = clip()
      return t
    }
    const sequence = () => ({
      type: 'PositionalSequence',
      length: 10,
      subUnitsPerUnit: 30,
      tracksByObject: Object.fromEntries(
        keys.map((k) => [k, maybeClip(tracks())]),
      ),
    })
    const statics = () => ({
      byObject: Object.fromEntries(
        keys.filter(() => random() < 0.7).map((k) => [k, some()]),
      ),
    })

    const project = core.getProject('fuzz ' + seed, {
      state: {
        sheetsById: {
          Page: {
            staticOverrides: statics(),
            sequencesById: {default: sequence(), mobile: sequence()},
            staticOverridesByVariant: {mobile: statics(), tablet: statics()},
            variantObjectOverrides: {
              mobile: keys.filter(() => random() < 0.7),
              tablet: keys.filter(() => random() < 0.7),
            },
          },
          Other: {
            staticOverrides: statics(),
            sequencesById: {default: sequence()},
          },
          $shared: {staticOverrides: {byObject: {Common: some()}}},
        },
        definitionVersion: '0.4.0',
        revisionHistory: ['r'],
      },
    })
    const disk = privateAPI(project)._onDiskStateAtom
    /** Sets a value in the state, keeping the identity of all that isn't on the path. */
    const setIn = (statePath, value) =>
      disk.reduce((state) => {
        const set = (at, i) =>
          i === statePath.length
            ? value
            : {...(at ?? {}), [statePath[i]]: set(at?.[statePath[i]], i + 1)}
        return set(state, 0)
      })

    const config = () => ({
      x: types.number(1, {range: [-5, 5]}),
      position: {x: 0, y: 0, z: 0},
      deep: {a: {b: 2, c: 3}},
      color: types.rgba({r: 0.1, g: 0.2, b: 0.3, a: 1}),
      label: types.stringLiteral('a', {a: 'A', b: 'B', c: 'C'}),
      isOn: false,
      text: 't',
      img: types.image('', {
        label: 'i',
        persist: seed % 3 === 0 ? false : undefined,
      }),
      tmp: 0,
    })
    /** All instances get the options of the one that is made last. */
    const makeObject = (sheet, key) => {
      const transient = random() < 0.8 ? ['tmp'] : ['tmp', 'position.x']
      return key === sheetProps
        ? sheet.props(config(), {transient})
        : sheet.object(key, config(), {
            ...(key === 'three'
              ? {shared: {key: 'Common', local: ['label', 'position.y']}}
              : {}),
            static: random() < 0.8 ? [] : ['x', 'color'],
            transient,
          })
    }
    const variants = ['default', 'mobile', 'tablet']
    const makeSheet = (id, instance) => {
      const sheet = project.sheet(id, instance)
      sheet.declareSequenceVariants(variants)
      return sheet
    }
    const sheets = [
      makeSheet('Page', 'default'),
      makeSheet('Page', 'second'),
      makeSheet('Other', 'default'),
    ]
    /** A place for an object, which some steps replace, and its subscriptions. */
    const slots = []
    for (const sheet of sheets) {
      for (const key of keys) {
        slots.push({sheet, key, object: makeObject(sheet, key), stops: []})
      }
    }

    const raf = core.createRafDriver({name: 'fuzz'})
    let time = 0
    let calls = []
    /** Values handed out, to see whether they are changed afterwards. */
    const held = []
    const hold = (v) => {
      if (v && typeof v === 'object') held.push([v, JSON.stringify(v)])
      return v
    }
    const plain = (v) =>
      v === undefined ? null : JSON.parse(JSON.stringify(v))

    let redundant = 0
    const countRedundant = (listener) => {
      let last
      return (...args) => {
        const json = JSON.stringify(args)
        if (json === last) {
          redundant++
          return
        }
        last = json
        listener(...args)
      }
    }
    const subscribe = (slot, i) => {
      const listener = countRedundant((values, meta) =>
        calls.push([i, plain(hold(values)), meta.variant]),
      )
      slot.stops.push(slot.object.onValuesChange(listener, raf))
    }

    slots.forEach((slot, i) => {
      if (random() < 0.5) subscribe(slot, i)
    })

    for (let step = 0; step < 70; step++) {
      const i = int(slots.length)
      const slot = slots[i]
      const api = privateAPI(slot.object)
      const [p, make] = pick(props)
      const pointerOf = (object) => p.reduce((at, key) => at[key], object.props)
      const {sheetId} = slot.sheet.address
      const onDisk = ['historic', 'sheetsById', sheetId]

      // The order decides which step a seed picks
      const actions = {
        sub: () => subscribe(slot, i),
        subProp() {
          const listener = countRedundant((v) =>
            calls.push([i, p, plain(hold(v))]),
          )
          slot.stops.push(core.onChange(pointerOf(slot.object), listener, raf))
        },
        unsub() {
          if (slot.stops.length)
            slot.stops.splice(int(slot.stops.length), 1)[0]()
        },
        initial() {
          slot.object.initialValue = some()
        },
        variant() {
          pick(sheets).setActiveSequenceVariant(pick(variants))
        },
        cold: () => plain(hold(val(pointerOf(slot.object)))),
        value: () => plain(hold(slot.object.value)),
        seek() {
          pick(sheets).sequence.position = random() * 10
        },
        seek2() {
          pick(sheets).sequence.position = random() * 10
        },
        visitor: () => void api.setVisitorValue(p, make()),
        unvisitor: () => void api.unsetVisitorValue(p),
        session: () => void api.setSessionOverride(p, make()),
        unsession: () => void api.unsetSessionOverride(p),
        remote() {
          api.setRemoteOverride(random() < 0.3 ? {} : some(0.3))
        },
        static() {
          setIn(
            [...onDisk, 'staticOverrides', 'byObject', slot.key, ...p],
            make(),
          )
        },
        unstatic() {
          setIn([...onDisk, 'staticOverrides', 'byObject', slot.key], undefined)
        },
        shared() {
          setIn(['historic', 'sheetsById', '$shared', 'staticOverrides'], {
            byObject: {Common: some()},
          })
        },
        ahistoric() {
          if (p[0] === 'img') return
          setIn(
            [
              'ahistoric',
              'sheetsById',
              sheetId,
              'staticOverrides',
              'byObject',
            ].concat(slot.key),
            some(0.3),
          )
        },
        tracks() {
          const variant =
            sheetId === 'Page' ? pick(['default', 'mobile']) : 'default'
          setIn(
            [...onDisk, 'sequencesById', variant, 'tracksByObject', slot.key],
            maybeClip(tracks()),
          )
        },
        untracks() {
          setIn(
            [...onDisk, 'sequencesById', 'default', 'tracksByObject', slot.key],
            undefined,
          )
        },
        detach() {
          if (slot.key === sheetProps) return
          for (const stop of slot.stops.splice(0)) stop()
          slot.sheet.detachObject(slot.key)
          slot.object = makeObject(slot.sheet, slot.key)
        },
        detachSubscribed() {
          if (slot.key === sheetProps) return
          slot.sheet.detachObject(slot.key)
          // Versions before this ended them left them on the old object
          for (const stop of slot.stops.splice(0)) stop()
          const old = slot.object
          slot.object = makeObject(slot.sheet, slot.key)
          return plain(old.value)
        },
        unload() {
          const old = slot.sheet
          const {sheetInstanceId} = old.address
          old.unload()
          const sheet = makeSheet(sheetId, sheetInstanceId)
          sheets[sheets.indexOf(old)] = sheet
          for (const other of slots.filter((q) => q.sheet === old)) {
            for (const stop of other.stops.splice(0)) stop()
            other.sheet = sheet
            other.object = makeObject(sheet, other.key)
          }
        },
        reconfigure() {
          slot.object.reconfigure({
            ...config(),
            x: types.number(int(5)),
            extra: int(9),
          })
        },
        play() {
          const {sequence} = pick(sheets)
          if (random() < 0.5) sequence.pause()
          else sequence.position = 0
        },
        isSeq: () => [
          api.isPropSequenced(p),
          api.isPropOverridden(p),
          plain(api.getValueWithoutVisitor(p)),
        ],
      }
      const what = pick(only ? only.split(',') : Object.keys(actions))
      const entry = {seed, step, i, what}
      log.push(entry)
      try {
        const read = actions[what]()
        if (read !== undefined) entry.read = read
      } catch (error) {
        entry.read = 'THREW ' + error.message.split('\n')[0]
      }

      raf.tick((time += 16))
      // The order among listeners isn't promised
      calls.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))
      entry.calls = calls
      calls = []
      entry.redundant = redundant
      redundant = 0
      entry.x = val(slots[0].object.props.position.x)
      if (step % 5 === 0) {
        entry.all = slots.map((q) => plain(val(q.object.props)))
      }
      entry.mutated = held.filter(
        ([v, was]) => JSON.stringify(v) !== was,
      ).length
      if (held.length > 200) held.splice(0, 100)
    }
    for (const slot of slots) for (const stop of slot.stops) stop()
  }
  process.stdout.write(JSON.stringify(log), () => process.exit())
}
