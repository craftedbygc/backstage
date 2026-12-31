/**
 * Leaks, long chains and many instances. The heap should level off, and rounds shouldn't get slower.
 *
 *   node --expose-gc devEnv/bench/stress.mjs [checkout] [case]
 */
import fs from 'node:fs'
import {createRequire} from 'node:module'
import os from 'node:os'
import path from 'node:path'
import {buildBundle, defaultRoot} from './buildBundle.mjs'
import {createState} from './scene.mjs'

const [root = defaultRoot, only] = process.argv.slice(2)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-stress-'))
const outfile = path.join(dir, 'bundle.cjs')
await buildBundle({root: path.resolve(root), outfile})
const core = createRequire(import.meta.url)(outfile)
fs.rmSync(dir, {recursive: true})
const {Atom, prism, val} = core.dataverse
const driver = core.createRafDriver({name: 'stress'})
core.setCoreRafDriver(driver)

const heap = () => {
  global.gc()
  global.gc()
  return (process.memoryUsage().heapUsed / 1048576).toFixed(1)
}
const time = (fn) => {
  const start = performance.now()
  fn()
  return (performance.now() - start).toFixed(1)
}
const noop = () => {}
const wait = () => new Promise((resolve) => setTimeout(resolve, 5))
let projects = 0
const createProject = async (objects) => {
  const project = core.getProject(`Stress ${projects++}`, {
    state: createState({objects}),
  })
  await wait()
  return project
}

/** Five rounds, with the heap before and after each. */
const rounds = (label, round) => {
  round(-1)
  const heaps = [heap()]
  const times = []
  for (let i = 0; i < 5; i++) {
    times.push(time(() => round(i)))
    heaps.push(heap())
  }
  console.log(`${label}: heap MB ${heaps.join(' ')}, ms ${times.join(' ')}`)
}

const churn = async (label, keyOf) => {
  const sheet = (await createProject(1)).sheet('Sheet 0')
  rounds(`${label}, 2,000 objects made and detached`, (round) => {
    for (let i = 0; i < 2000; i++) {
      const key = keyOf(round, i)
      const object = sheet.object(key, {x: 0, y: 0, p: {z: 1}})
      object.onValuesChange(noop)()
      sheet.detachObject(key)
    }
    driver.tick(performance.now())
  })
}

const unload = async (label, unsubscribe) => {
  const project = await createProject(50)
  let instance = 0
  rounds(`${label}, 2,500 objects`, () => {
    for (let i = 0; i < 50; i++) {
      const sheet = project.sheet('Sheet 0', `instance ${instance++}`)
      const {position} = sheet.sequence.pointer
      const stopSequence = core.onChange(position, noop)
      for (let o = 0; o < 50; o++) {
        const object = sheet.object(`o${o}`, {x: 0, y: 0})
        const stops = [
          object.onValuesChange(noop),
          core.onChange(object.props.x, noop),
        ]
        if (unsubscribe) object.onDetach(() => stops.forEach((stop) => stop()))
      }
      if (unsubscribe) stopSequence()
      sheet.unload()
    }
    driver.tick(performance.now())
  })
}

const cases = {
  'new keys': () => churn('new keys', (round, i) => `o${round}_${i}`),
  'same keys': () => churn('same keys', (_, i) => `o${i}`),
  unload: () => unload('sheets unloaded while subscribed', false),
  'unload unsubscribed': () =>
    unload('sheets unloaded, unsubscribed on detach', true),

  chain() {
    for (const length of [500, 1000, 2000, 3000, 5000]) {
      const atom = new Atom(0)
      let last = prism(() => val(atom.pointer))
      for (let i = 0; i < length; i++) {
        const below = last
        last = prism(() => below.getValue() + 1)
      }
      const {error} = console
      let result
      console.error = noop
      try {
        last.keepHot()
        result = last.getValue()
      } catch (e) {
        result = e.message
      }
      console.error = error
      console.log(`chain of ${length} prisms: ${result}`)
    }
  },

  diamond() {
    for (const levels of [10, 15, 20]) {
      const atom = new Atom(1)
      let last = prism(() => val(atom.pointer))
      for (let i = 0; i < levels; i++) {
        const below = last
        last = prism(() => below.getValue() + below.getValue())
      }
      const cold = time(() => last.getValue())
      last.keepHot()
      const hot = time(() => {
        atom.set(2)
        last.getValue()
      })
      console.log(`diamond of ${levels} levels: cold ${cold}, hot ${hot} ms`)
    }
  },

  async instances() {
    const project = await createProject(20)
    for (const count of [10, 100, 300]) {
      const sheets = []
      const create = time(() => {
        for (let i = 0; i < count; i++) {
          const sheet = project.sheet('Sheet 0', `${count} ${i}`)
          sheets.push(sheet)
          for (let o = 0; o < 20; o++) {
            sheet
              .object(`Group 0 / Item ${o}`, {
                position: {x: 0, y: 0, z: 0},
                opacity: 1,
              })
              .onValuesChange(noop)
          }
        }
      })
      for (const sheet of sheets) {
        sheet.sequence.play({iterationCount: Infinity})
      }
      let now = performance.now() + 100
      const frames = time(() => {
        for (let i = 0; i < 30; i++) driver.tick((now += 16))
      })
      console.log(
        `${count} instances of 20 objects: create ${create} ms, frame ${(
          frames / 30
        ).toFixed(2)} ms`,
      )
      project.unloadSheets()
    }
  },
}

for (const [name, run] of Object.entries(cases)) {
  if (!only || name === only) await run()
}
process.exit(0)
