/**
 * Runs one scenario in this process and prints its result as JSON. A process
 * runs only one, so that each starts with code V8 hasn't optimized, like a page.
 *
 *   node --expose-gc devEnv/bench/scenario.mjs <bundle.cjs> <scenario>
 */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {createScene, createState, shapes, objectKeyOf} from './scene.mjs'

const [bundle, name] = process.argv.slice(2)
const require = createRequire(pathToFileURL(bundle))

const now = () => performance.now()
const gc = globalThis.gc ?? (() => {})
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
const heap = () => {
  gc()
  gc()
  return process.memoryUsage().heapUsed
}

let sink = 0
/** What an app does with the values: read every one of them. */
const consume = (values) => {
  for (const key in values) {
    const value = values[key]
    if (typeof value === 'object') consume(value)
    else if (typeof value === 'number') sink += value
    else if (typeof value === 'string') sink += value.length
  }
}

const tStart = now()
const core = require(bundle)
const moduleMs = now() - tStart

const driver = core.createRafDriver({name: 'bench'})
core.setCoreRafDriver(driver)
let time = 0
// Never behind the clock: `play()` starts at the time it is called
const tick = () => driver.tick((time = Math.max(time + 1000 / 60, now())))

/** Times `frame` once it is warm, and what it allocates. */
function measureFrames(frame, {warmup = 300, frames = 600} = {}) {
  let cold = 0
  for (let i = 0; i < warmup; i++) {
    const t = now()
    frame()
    if (i < 30) cold += now() - t
  }
  gc()
  const times = []
  let allocated = 0
  for (let i = 0; i < frames; i++) {
    const before = process.memoryUsage().heapUsed
    const t = now()
    frame()
    times.push(now() - t)
    const delta = process.memoryUsage().heapUsed - before
    // Negative when a collection ran in between
    if (delta > 0) allocated += delta
  }
  times.sort((a, b) => a - b)
  const at = (p) => times[Math.floor(times.length * p)]
  return {
    frameMs: at(0.5),
    p95Ms: at(0.95),
    meanMs: times.reduce((a, b) => a + b) / frames,
    first30Ms: cold / 30,
    kbPerFrame: allocated / frames / 1024,
  }
}

/** Startup, step by step, in a process that has run nothing yet. */
function init(options) {
  return async () => {
    const state = createState(options)
    const heapBefore = heap()
    const t0 = now()
    const {sheets, objects} = createScene(core, options, state)
    const t1 = now()
    const heapCreated = heap()
    const t2 = now()
    for (const object of objects) object.onValuesChange(consume)
    const t3 = now()
    const heapSubscribed = heap()
    await settle()
    for (const sheet of sheets) sheet.sequence.play({iterationCount: Infinity})
    const t4 = now()
    tick()
    const t5 = now()
    return {
      moduleMs,
      createMs: t1 - t0,
      subscribeMs: t3 - t2,
      firstFrameMs: t5 - t4,
      totalMs: t1 - t0 + (t3 - t2) + (t5 - t4),
      kbPerObjectCreated: (heapCreated - heapBefore) / objects.length / 1024,
      kbPerObjectSubscribed:
        (heapSubscribed - heapCreated) / objects.length / 1024,
    }
  }
}

/** Playback with every object subscribed. */
function play(options, subscribe = (object) => object.onValuesChange(consume)) {
  return async () => {
    const {sheets, objects} = createScene(core, options)
    for (const object of objects) subscribe(object)
    await settle()
    for (const sheet of sheets) sheet.sequence.play({iterationCount: Infinity})
    return measureFrames(tick)
  }
}

const scenarios = {
  'init/50': init({objects: 50}),
  'init/200': init({objects: 200}),
  'init/1000': init({objects: 1000}),
  'init/3000-small': init({objects: 3000, shape: 'flat3', keyframes: 2}),
  'init/1000-static': init({objects: 1000, sequenced: 0}),

  'play/200x10': play({objects: 200}),
  'play/1000x3': play({objects: 1000, shape: 'flat3'}),
  'play/1000x10': play({objects: 1000}),
  'play/200x4-colors': play({objects: 200, shape: 'colors'}),
  // One moving object among many that don't.
  'play/1-of-1000': play({objects: 1000, sequenced: 1}),
  'play/20-sheets-x-20': play({objects: 20, sheets: 20}),
  'play/200-clips': play({objects: 201, clipsFrom: 1}),
  'play/200x10-onChange-per-prop': play({objects: 200}, (object) => {
    for (const [[a, b]] of shapes.transform.leaves) {
      const pointer = b ? object.props[a][b] : object.props[a]
      core.onChange(pointer, (v) => (sink += v))
    }
  }),

  /** Like `useFrame(() => mesh.position.x = object.value.x)`. */
  'read/200x10-value': async () => {
    const {sheets, objects} = createScene(core, {objects: 200})
    await settle()
    sheets[0].sequence.play({iterationCount: Infinity})
    return measureFrames(() => {
      tick()
      for (const object of objects) consume(object.value)
    })
  },
  /** `val()` of a pointer that nothing keeps hot. */
  'read/200-cold-val': async () => {
    const {sheets, objects} = createScene(core, {objects: 200})
    await settle()
    sheets[0].sequence.play({iterationCount: Infinity})
    return measureFrames(
      () => {
        tick()
        for (const object of objects) sink += core.val(object.props.position.x)
      },
      {warmup: 60, frames: 100},
    )
  },

  /** Page scroll and scroll libraries set the position themselves. */
  'scrub/200x10': async () => {
    const {sheets, objects} = createScene(core, {objects: 200})
    for (const object of objects) object.onValuesChange(consume)
    await settle()
    const {sequence} = sheets[0]
    let i = 0
    return measureFrames(() => {
      sequence.position = (i++ % 600) / 60
      tick()
    })
  },
  /** Only the cost of setting and reading the position. */
  'scrub/position-only-x100': async () => {
    const {sheets} = createScene(core, {objects: 1})
    await settle()
    const {sequence} = sheets[0]
    let i = 0
    return measureFrames(() => {
      for (let n = 0; n < 100; n++) {
        sequence.position = (i++ % 600) / 60
        sink += sequence.position
      }
    })
  },

  /** The page sets values each frame, for example from the mouse. */
  'set/200-initialValue': async () => {
    const {objects} = createScene(core, {objects: 200, sequenced: 0})
    for (const object of objects) object.onValuesChange(consume)
    await settle()
    let i = 0
    return measureFrames(() => {
      i++
      for (const object of objects) object.initialValue = {position: {x: i}}
      tick()
    })
  },
  /** Studio changes one static value (as when dragging it) on a busy sheet. */
  'edit/1-static-of-500': async () => {
    const {project, objects} = createScene(core, {objects: 500, sequenced: 250})
    for (const object of objects) object.onValuesChange(consume)
    await settle()
    const atom = core.privateAPI(project)._onDiskStateAtom
    let i = 0
    return measureFrames(() => {
      i++
      atom.setByPointer(
        (p) =>
          p.historic.sheetsById['Sheet 0'].staticOverrides.byObject[
            objectKeyOf(400)
          ].position.x,
        i,
      )
      tick()
    })
  },

  ...dataverseScenarios(),
  ...extraScenarios(),
}

function extraScenarios() {
  const {Atom, prism, val} = core.dataverse
  const {transform} = shapes

  /** A scene whose objects are all subscribed, playing. */
  const playing = (options, subscribe, frame = tick) => {
    return async () => {
      const {sheets, objects} = createScene(core, options)
      for (const object of objects) {
        if (subscribe) subscribe(object)
        else object.onValuesChange(consume)
      }
      await settle()
      sheets[0].sequence.play({iterationCount: Infinity})
      return measureFrames(() => frame(objects, sheets[0]))
    }
  }

  /** Changes one value on disk each frame, as Studio does, among 500 objects. */
  const editing = (options, edit) => async () => {
    const {project, objects} = createScene(core, {objects: 500, ...options})
    for (const object of objects) object.onValuesChange(consume)
    await settle()
    const disk = core.privateAPI(project)._onDiskStateAtom
    const change = edit(disk, objects)
    let i = 0
    return measureFrames(
      () => {
        change(i++)
        tick()
      },
      {warmup: 100, frames: 300},
    )
  }
  const withMouse = {
    sequenced: 250,
    config: (types) => ({...transform.config(types), mouse: 0}),
    objectOptions: {transient: ['mouse']},
  }
  const oneStatic = () => ({position: {x: 1}})

  const loadProject = async (options) => {
    const state = createState(options)
    const project = core.getProject('Bench project', {state})
    await settle()
    return project
  }

  /** Many instances of one sheet of 20 objects, like a list of components. */
  const addInstance = (project, i, onChange) => {
    const sheet = project.sheet('Sheet 0', `i${i}`)
    for (let o = 0; o < 20; o++) {
      sheet
        .object(objectKeyOf(o), transform.config(core.types))
        .onValuesChange(onChange)
    }
  }

  /** Time to create and subscribe 1000 objects that have one more prop. */
  const start1000 = (extraProp) => async () => {
    const project = await loadProject({objects: 1000, statics: oneStatic})
    const t = now()
    const sheet = project.sheet('Sheet 0')
    for (let o = 0; o < 1000; o++) {
      sheet
        .object(objectKeyOf(o), {
          ...transform.config(core.types),
          ...extraProp(core.types),
        })
        .onValuesChange(consume)
    }
    return {ms: now() - t}
  }

  /** 100 instances of a sheet that nothing subscribes to. */
  const idleSheets = (frame) => async () => {
    const project = await loadProject({objects: 2})
    const sheets = Array.from({length: 100}, (_, i) =>
      project.sheet('Sheet 0', `i${i}`),
    )
    let i = 0
    return measureFrames(() => frame(sheets, i++))
  }

  return {
    'extra/play-200-mixed-types': playing({objects: 200, shape: 'mixed'}),
    // run.mjs leaves out its V8 flags for names ending in "-default-flags"
    'extra/play-200x10-default-flags': playing({objects: 200}),
    'extra/play-1000x3-default-flags': playing({objects: 1000, shape: 'flat3'}),
    'extra/play-200x10-in-variant': playing({objects: 200, variants: true}),
    'extra/play-200x10-layers-set': playing({objects: 200}, (object) => {
      const api = core.privateAPI(object)
      api.setVisitorValue(['position', 'x'], 3)
      api.setSessionOverride(['rotation', 'y'], 2)
      api.setRemoteOverride({scale: {x: 2}})
      object.onValuesChange(consume)
    }),
    'extra/play-5-of-500-subscribed': async () => {
      const {sheets, objects} = createScene(core, {objects: 500})
      for (const object of objects.slice(0, 5)) object.onValuesChange(consume)
      await settle()
      sheets[0].sequence.play({iterationCount: Infinity})
      return measureFrames(tick)
    },
    'extra/play-20x10-400-keyframes': playing({objects: 20, keyframes: 400}),
    'extra/play-200x10-one-prop-per-object': playing({objects: 200}, (object) =>
      core.onChange(object.props.position.x, (v) => (sink += v)),
    ),
    'extra/play-200x10-compound-pointer': playing({objects: 200}, (object) =>
      core.onChange(object.props.position, (v) => (sink += v.x)),
    ),

    'extra/read-200x10-value-and-3-hot-vals': playing(
      {objects: 200},
      undefined,
      (objects) => {
        tick()
        for (const object of objects) {
          sink +=
            object.value.position.x +
            val(object.props.position.y) +
            val(object.props.scale.x)
        }
      },
    ),
    'extra/scroll-200x10-5-positions-per-frame': async () => {
      const {sheets, objects} = createScene(core, {objects: 200})
      for (const object of objects) object.onValuesChange(consume)
      await settle()
      let i = 0
      return measureFrames(() => {
        for (let n = 0; n < 5; n++)
          sheets[0].sequence.position = (i++ % 600) / 60
        tick()
      })
    },
    /** What `useVal()` of @unseenco/backstage/react does for each prop, without React. */
    'extra/use-val-100x10': async () => {
      const {sheets, objects} = createScene(core, {objects: 100})
      await settle()
      const stale = new Set()
      for (const object of objects) {
        for (const [path] of transform.leaves) {
          const pointer = path.reduce((at, key) => at[key], object.props)
          const atom = new Atom(() => val(pointer))
          const derived = prism(() => atom.prism.getValue()())
          const item = {derived, atom, pointer, last: undefined}
          derived.onStale(() => stale.add(item))
          item.last = derived.getValue()
        }
      }
      sheets[0].sequence.play({iterationCount: Infinity})
      return measureFrames(() => {
        tick()
        for (const item of stale) {
          const value = item.derived.getValue()
          if (value === item.last) continue
          item.last = value
          item.atom.set(() => val(item.pointer))
          sink += item.derived.getValue()
        }
        stale.clear()
      })
    },

    'extra/edit-static-of-500-with-transient': editing(
      {...withMouse, statics: oneStatic},
      (disk) => (i) =>
        disk.setByPointer(
          (p) =>
            p.historic.sheetsById['Sheet 0'].staticOverrides.byObject[
              objectKeyOf(400)
            ].position.x,
          i,
        ),
    ),
    'extra/edit-keyframe-of-500': editing(
      {},
      (disk) => (i) =>
        disk.setByPointer(
          (p) =>
            p.historic.sheetsById['Sheet 0'].sequencesById.default
              .tracksByObject[objectKeyOf(4)].trackData.t4_0.keyframes[0].value,
          i,
        ),
    ),
    'extra/edit-ahistoric-of-500': editing(withMouse, (disk, objects) => {
      const byObject = Object.fromEntries(
        objects.map((_, o) => [objectKeyOf(o), {opacity: 0.5}]),
      )
      disk.setByPointer((p) => p.ahistoric.sheetsById, {
        'Sheet 0': {staticOverrides: {byObject}},
      })
      tick()
      return (i) =>
        disk.setByPointer(
          (p) =>
            p.ahistoric.sheetsById['Sheet 0'].staticOverrides.byObject[
              objectKeyOf(4)
            ].opacity,
          i % 2,
        )
    }),

    'extra/instances-60x20-one-per-frame': async () => {
      const project = await loadProject({objects: 20})
      let calls = 0
      const t = now()
      for (let i = 0; i < 60; i++) {
        addInstance(project, i, () => calls++)
        tick()
      }
      return {ms: now() - t, calls}
    },
    'extra/instances-300x20-at-once': async () => {
      const project = await loadProject({objects: 20})
      let calls = 0
      const t0 = now()
      for (let i = 0; i < 300; i++) addInstance(project, i, () => calls++)
      const t1 = now()
      tick()
      return {ms: t1 - t0, firstFrameMs: now() - t1, calls}
    },

    /** A small page, from the project to the first values. */
    'extra/init-8-first-values': async () => {
      const state = createState({objects: 8})
      await settle()
      const t = now()
      const sheet = core.getProject('Bench project', {state}).sheet('Sheet 0')
      for (let o = 0; o < 8; o++) {
        sheet
          .object(objectKeyOf(o), transform.config(core.types))
          .onValuesChange(consume)
      }
      return {ms: now() - t}
    },
    'extra/heap-1000-mixed-subscribed': async () => {
      const state = createState({objects: 1000, shape: 'mixed'})
      const before = heap()
      const sheet = core.getProject('Bench project', {state}).sheet('Sheet 0')
      for (let o = 0; o < 1000; o++) {
        sheet
          .object(objectKeyOf(o), shapes.mixed.config(core.types))
          .onValuesChange(consume)
      }
      return {kbPerObject: (heap() - before) / 1024 / 1000}
    },
    /** Objects that come and go under the same keys, as components do. */
    'extra/make-detach-50-of-500': async () => {
      const {sheets} = createScene(core, {objects: 500})
      await settle()
      return measureFrames(
        () => {
          for (let i = 0; i < 50; i++) {
            const key = objectKeyOf(500 + i)
            sheets[0]
              .object(key, transform.config(core.types))
              .onValuesChange(consume)()
            sheets[0].detachObject(key)
          }
        },
        {warmup: 30, frames: 60},
      )
    },

    // The last is what the other three are compared with
    'extra/init-1000-transient-prop': async () => {
      const project = await loadProject({objects: 1000, statics: oneStatic})
      const t = now()
      const sheet = project.sheet('Sheet 0')
      for (let o = 0; o < 1000; o++) {
        sheet
          .object(objectKeyOf(o), withMouse.config(core.types), {
            transient: ['mouse'],
          })
          .onValuesChange(consume)
      }
      return {ms: now() - t}
    },
    'extra/init-1000-unpersisted-image': start1000((types) => ({
      img: types.image('', {persist: false}),
    })),
    'extra/init-1000-image': start1000((types) => ({img: types.image('')})),
    'extra/init-1000-plain-number': start1000(() => ({mouse: 0})),

    'extra/reconfigure-200-of-1000': async () => {
      const {sheets, objects} = createScene(core, {
        objects: 1000,
        statics: oneStatic,
      })
      await settle()
      for (const object of objects) object.onValuesChange(consume)
      const t = now()
      for (let o = 0; o < 200; o++) {
        sheets[0].object(
          objectKeyOf(o),
          {...transform.config(core.types), extra: 1},
          {reconfigure: true},
        )
      }
      tick()
      return {ms: now() - t}
    },

    'extra/set-100-idle-positions': idleSheets((sheets, i) => {
      for (const sheet of sheets) sheet.sequence.position = (i % 600) / 60
    }),
    'extra/read-100-idle-positions': idleSheets((sheets) => {
      for (const sheet of sheets) sink += sheet.sequence.position
    }),

    /** A dependency is stale, but its value and so the other 5000 aren't. */
    'extra/dv-5000-deps-stale-unchanged': async () => {
      const atom = new Atom({
        v: Array.from({length: 5000}, (_, i) => i),
        o: {t: 0},
      })
      const positive = prism(() => val(atom.pointer.o.t) >= 0)
      const sum = prism(() => {
        let total = 0
        for (let i = 0; i < 5000; i++) total += val(atom.pointer.v[i])
        return total + (positive.getValue() ? 1 : 0)
      })
      sum.keepHot()
      sum.getValue()
      let i = 0
      return measureFrames(() => {
        atom.setByPointer((p) => p.o.t, i++)
        sink += sum.getValue()
      })
    },
    'extra/dv-5000-deps-last-changes': async () => {
      const atoms = Array.from({length: 5000}, (_, i) => new Atom(i))
      const pointers = atoms.map((atom) => atom.pointer)
      const sum = prism(() => {
        let total = 0
        for (const p of pointers) total += val(p)
        return total
      })
      sum.keepHot()
      let i = 0
      return measureFrames(() => {
        atoms[4999].set(i++)
        sink += sum.getValue()
      })
    },
    'extra/dv-200-deps-new-order': async () => {
      const order = new Atom(0)
      const pointers = Array.from({length: 200}, (_, i) => new Atom(i).pointer)
      const sum = prism(() => {
        const shift = val(order.pointer)
        let total = 0
        for (let i = 0; i < 200 - (shift % 5); i++) {
          total += val(pointers[(i * 7 + shift * 13) % 200])
        }
        return total
      })
      sum.keepHot()
      let i = 0
      return measureFrames(() => {
        order.set(i++)
        sink += sum.getValue()
      })
    },
    'extra/dv-2000-on-stale-readers': async () => {
      const atom = new Atom(0)
      const prisms = Array.from({length: 2000}, (_, i) => {
        const p = prism(() => val(atom.pointer) > i)
        p.onStale(() => sink++)
        p.getValue()
        return p
      })
      let i = 0
      return measureFrames(() => {
        atom.set(i++)
        for (const p of prisms) if (p.getValue()) sink++
      })
    },
    'extra/dv-1000-new-prisms-hot-dropped': async () => {
      const atom = new Atom({x: 1})
      return measureFrames(() => {
        for (let i = 0; i < 1000; i++) {
          const p = prism(() => val(atom.pointer.x) + i)
          const stop = p.keepHot()
          sink += p.getValue()
          stop()
        }
      })
    },
  }
}

function dataverseScenarios() {
  const {Atom, prism, val, pointer, Ticker} = core.dataverse
  const perOp = (ops, fn, conf) => async () => {
    const {frameMs, kbPerFrame} = measureFrames(await fn(), conf)
    return {
      nsPerOp: (frameMs * 1e6) / ops,
      bytesPerOp: (kbPerFrame * 1024) / ops,
    }
  }
  return {
    /** One atom, 1000 props with a prism each, one changes. */
    'dv/atom-set-1-of-1000': perOp(1, () => {
      const atom = new Atom(
        Object.fromEntries(Array.from({length: 1000}, (_, i) => [`k${i}`, i])),
      )
      for (const key in atom.get())
        prism(() => val(atom.pointer[key])).keepHot()
      let i = 0
      return () => atom.setByPointer((p) => p.k500, i++)
    }),
    'dv/hot-pointer-read': perOp(1000, () => {
      const atom = new Atom({a: {b: {c: 1}}})
      prism(() => val(atom.pointer.a.b.c)).keepHot()
      return () => {
        for (let i = 0; i < 1000; i++) sink += val(atom.pointer.a.b.c)
      }
    }),
    'dv/cold-pointer-read': perOp(1000, () => {
      const atom = new Atom({a: {b: {c: 1}}})
      return () => {
        for (let i = 0; i < 1000; i++) sink += val(atom.pointer.a.b.c)
      }
    }),
    /** A prism that goes hot and cold again. */
    'dv/hot-cold': perOp(1000, () => {
      const atom = new Atom(0)
      const prisms = Array.from({length: 1000}, () =>
        prism(() => val(atom.pointer)),
      )
      return () => {
        for (const p of prisms) p.onStale(() => {})()
      }
    }),
    /** 1 source → 1000 dependents → 1000 listeners. */
    'dv/fan-out-1000': perOp(1000, () => {
      const atom = new Atom(0)
      const ticker = new Ticker()
      for (let i = 0; i < 1000; i++) {
        prism(() => val(atom.pointer) + i).onChange(ticker, (v) => (sink += v))
      }
      let i = 0
      ticker.tick(0)
      return () => {
        atom.set(++i)
        ticker.tick(i)
      }
    }),
    /** A chain of 1000 prisms. */
    'dv/chain-1000': perOp(1000, () => {
      const atom = new Atom(0)
      let last = prism(() => val(atom.pointer))
      for (let i = 0; i < 1000; i++) {
        const previous = last
        last = prism(() => previous.getValue() + 1)
        // Hot one at a time, or making the last one hot overflows the stack
        last.keepHot()
      }
      let i = 0
      return () => {
        atom.set(++i)
        sink += last.getValue()
      }
    }),
    'dv/new-atom': perOp(1000, () => () => {
      for (let i = 0; i < 1000; i++) sink += new Atom(i).get()
    }),
    'dv/new-pointer-path': perOp(1000, () => () => {
      const root = {}
      for (let i = 0; i < 1000; i++) if (pointer({root, path: []}).a.b) sink++
    }),
  }
}

if (!name) {
  console.log(JSON.stringify(Object.keys(scenarios)))
} else {
  const result = await scenarios[name]()
  result.sink = sink
  console.log(JSON.stringify(result))
}
process.exit(0)
