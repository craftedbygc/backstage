/** Generated projects for the benchmarks. */

const LENGTH = 10

const bezier = {
  type: 'bezier',
  connectedRight: true,
  handles: [0.5, 1, 0.5, 0],
}

const track = (id, name, valueAt, keyframeCount) => ({
  type: 'BasicKeyframedTrack',
  __debugName: `${id}:${name}`,
  keyframes: Array.from({length: keyframeCount}, (_, i) => ({
    ...bezier,
    id: `${id}k${i}`,
    position: (i / (keyframeCount - 1)) * LENGTH,
    value: valueAt(i),
  })),
})

/** The leaves of each kind of object: path → value of keyframe `i` of object `o`. */
export const shapes = {
  /** What a DOM element or a mesh usually has. */
  transform: {
    config: (types) => ({
      position: {x: 0, y: 0, z: 0},
      rotation: {x: 0, y: 0, z: 0},
      scale: {x: 1, y: 1, z: 1},
      opacity: types.number(1, {range: [0, 1]}),
    }),
    leaves: [
      ...['position', 'rotation', 'scale'].flatMap((group) =>
        ['x', 'y', 'z'].map((axis) => [
          [group, axis],
          (i, o) => ((i * 97 + o * 31) % 90) / 10,
        ]),
      ),
      [['opacity'], (i) => (i % 2 === 0 ? 1 : 0.4)],
    ],
  },
  /** One prop of each of the other types. Not all of them are sequenced. */
  mixed: {
    config: (types) => ({
      x: 0,
      y: 0,
      label: types.stringLiteral('a', {a: 'A', b: 'B'}),
      text: 'hello',
      on: true,
      img: types.image('', {label: 'i'}),
      color: types.rgba({r: 1, g: 0, b: 0, a: 1}),
      n: {a: {b: 0, c: 0}, d: 1},
    }),
    leaves: [
      [['x'], (i) => i * 3],
      [['n', 'a', 'b'], (i) => i],
      [['color'], (i) => ({r: (i % 3) / 2, g: 0.2, b: 0.3, a: 1})],
      [['on'], (i) => i % 2 === 0],
      [['text'], (i) => 't' + i],
      [['label'], (i) => (i % 2 ? 'a' : 'b')],
    ],
  },
  flat3: {
    config: () => ({x: 0, y: 0, z: 0}),
    leaves: ['x', 'y', 'z'].map((axis) => [
      [axis],
      (i, o) => (i * 97 + o * 31) % 90,
    ]),
  },
  colors: {
    config: (types) => ({
      a: types.rgba(),
      b: types.rgba(),
      c: types.rgba(),
      d: types.rgba(),
    }),
    leaves: ['a', 'b', 'c', 'd'].map((key) => [
      [key],
      (i, o) => ({
        r: ((i + o) % 5) / 4,
        g: (i % 3) / 2,
        b: 1 - (i % 4) / 3,
        a: 1,
      }),
    ]),
  },
}

export const objectKeyOf = (o) => `Group ${o >> 4} / Item ${o}`

export function buildState({
  objects,
  shape = 'transform',
  /** How many of the objects have keyframes. The rest have static values. */
  sequenced = objects,
  keyframes = 8,
  sheets = 1,
  /** Objects from this one on play the keyframes of the first with a clip. */
  clipsFrom = Infinity,
  /** Static values of every object, instead of those of the objects without keyframes. */
  statics,
  /** Adds a "mobile" variant with the same values, which every object overrides. */
  variants = false,
}) {
  const {leaves} = shapes[shape]
  const sheetsById = {}
  for (let s = 0; s < sheets; s++) {
    const sheetId = `Sheet ${s}`
    const tracksByObject = {}
    const byObject = {}
    for (let o = 0; o < objects; o++) {
      const key = objectKeyOf(o)
      if (o >= clipsFrom) {
        tracksByObject[key] = {
          trackIdByPropPath: {},
          trackData: {
            [`c${o}`]: {
              type: 'SequenceClipTrack',
              source: {sheetId, objectKey: objectKeyOf(0), variant: 'default'},
              start: 0,
              duration: LENGTH,
              mode: 'replace',
            },
          },
        }
      } else if (o < sequenced) {
        const trackData = {}
        const trackIdByPropPath = {}
        leaves.forEach(([path, valueAt], l) => {
          const id = `t${o}_${l}`
          trackIdByPropPath[JSON.stringify(path)] = id
          trackData[id] = track(
            id,
            path.join('.'),
            (i) => valueAt(i, o),
            keyframes,
          )
        })
        tracksByObject[key] = {trackData, trackIdByPropPath}
      } else if (!statics) {
        const values = {}
        for (const [path, valueAt] of leaves) {
          let parent = values
          for (const p of path.slice(0, -1)) parent = parent[p] ??= {}
          parent[path.at(-1)] = valueAt(1, o)
        }
        byObject[key] = values
      }
      if (statics) byObject[key] = statics(o)
    }
    const sequence = {
      type: 'PositionalSequence',
      length: LENGTH,
      subUnitsPerUnit: 60,
      tracksByObject,
    }
    sheetsById[sheetId] = {
      staticOverrides: {byObject},
      sequencesById: {default: sequence},
    }
    if (variants) {
      Object.assign(sheetsById[sheetId], {
        sequencesById: {default: sequence, mobile: sequence},
        variantObjectOverrides: {
          mobile: Array.from({length: objects}, (_, o) => objectKeyOf(o)),
        },
        staticOverridesByVariant: {mobile: {byObject}},
      })
    }
  }
  return {definitionVersion: '0.4.0', revisionHistory: ['bench'], sheetsById}
}

/** An app gets its state from JSON.parse, which affects how V8 stores it. */
export const createState = (options) =>
  JSON.parse(JSON.stringify(buildState(options)))

/** Creates every sheet and object of a generated project. */
export function createScene(core, options, state = createState(options)) {
  const project = core.getProject('Bench project', {state})
  const {config = shapes[options.shape ?? 'transform'].config, objectOptions} =
    options
  const sheets = []
  const objects = []
  for (let s = 0; s < (options.sheets ?? 1); s++) {
    const sheet = project.sheet(`Sheet ${s}`)
    sheets.push(sheet)
    if (options.variants) {
      sheet.declareSequenceVariants(['default', 'mobile'])
      sheet.setActiveSequenceVariant('mobile')
    }
    for (let o = 0; o < options.objects; o++) {
      objects.push(
        sheet.object(objectKeyOf(o), config(core.types), objectOptions),
      )
    }
  }
  return {project, sheets, objects}
}
