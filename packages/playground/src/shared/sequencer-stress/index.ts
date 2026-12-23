/**
 * A busy sequence for measuring the sequencer: many objects, several props
 * each, and keyframes on every track. Used to record the phase 5 performance
 * numbers (see planning/studio-ui-refresh.md).
 *
 * Query parameters:
 * - `objects` (default 24): how many sheet objects.
 * - `keys` (default 8): keyframes per track.
 * - `clips` (default 0): how many of the objects play the keyframes of the
 *   first one with animation clips, instead of having their own.
 * - `overlap` (default 1): how many clips each of those has at any time. All
 *   but the first add to it.
 * - `play`: start playing in a loop on load.
 * - `profile`: count React renders by component (see `reactProfile.ts`).
 *
 * Studio runs without persistent storage, so every load starts from the
 * generated state (floating panels; dock them with the toolbar button).
 */
// Must come first: it installs a DevTools hook before react-dom loads.
import './reactProfile'
import studio from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'

const params = new URLSearchParams(location.search)
const objectCount = clampInt(params.get('objects'), 24, 1, 500)
const keysPerTrack = clampInt(params.get('keys'), 8, 2, 200)
const clipCount = clampInt(params.get('clips'), 0, 0, 499)
const clipOverlap = clampInt(params.get('overlap'), 1, 1, 20)
const length = 10

studio.initialize({usePersistentStorage: false})

const objectConfig = {
  pos: {
    x: types.number(0, {range: [0, 1000]}),
    y: types.number(0, {range: [0, 1000]}),
    z: types.number(0),
  },
  rotation: {
    x: types.number(0),
    y: types.number(0),
    z: types.number(0),
  },
  scale: types.number(1, {range: [0, 4]}),
  opacity: types.number(1, {range: [0, 1]}),
  color: types.rgba({r: 1, g: 1, b: 1, a: 1}),
  visible: types.boolean(true),
}

/** Simple prop paths that get a track, with a value for keyframe `i`. */
const tracks: Array<
  [path: string[], value: (i: number, o: number) => unknown]
> = [
  [['pos', 'x'], (i, o) => ((i * 97 + o * 31) % 900) + 20],
  [['pos', 'y'], (i, o) => ((i * 53 + o * 17) % 500) + 20],
  [['pos', 'z'], (i) => i * 10],
  [['rotation', 'x'], (i) => (i % 2) * 45],
  [['rotation', 'y'], (i, o) => ((i + o) % 4) * 90],
  [['rotation', 'z'], (i) => i * 30],
  [['scale'], (i) => 0.5 + (i % 3) * 0.5],
  [['opacity'], (i) => (i % 2 === 0 ? 1 : 0.4)],
  [
    ['color'],
    (i, o) => ({
      r: ((i + o) % 5) / 4,
      g: (i % 3) / 2,
      b: 1 - (i % 4) / 3,
      a: 1,
    }),
  ],
  [['visible'], (i) => i % 4 !== 3],
]

function objectKey(o: number) {
  return `Layer ${String(Math.floor(o / 8) + 1)} / Item ${String(
    o + 1,
  ).padStart(3, '0')}`
}

function buildState() {
  const tracksByObject: Record<string, unknown> = {}
  for (let o = 0; o < objectCount; o++) {
    if (o > 0 && o >= objectCount - clipCount) {
      tracksByObject[objectKey(o)] = {
        trackIdByPropPath: {},
        trackData: Object.fromEntries(
          Array.from({length: clipOverlap}, (_, c) => [
            `c${o}_${c}`,
            {
              type: 'SequenceClipTrack',
              source: {sheetId: 'Stress', objectKey: objectKey(0)},
              start: 0,
              duration: length,
              cycleDuration: 5 + (o % 4),
              ...(c > 0 && {mode: 'add'}),
            },
          ]),
        ),
      }
      continue
    }
    const trackIdByPropPath: Record<string, string> = {}
    const trackData: Record<string, unknown> = {}
    tracks.forEach(([path, value], t) => {
      const trackId = `t${o}_${t}`
      trackIdByPropPath[JSON.stringify(path)] = trackId
      const keyframes = []
      for (let i = 0; i < keysPerTrack; i++) {
        // Stagger keyframes per track so dots don't all line up.
        const position =
          Math.round(((i + ((o + t) % 3) * 0.2) / keysPerTrack) * length * 30) /
          30
        keyframes.push({
          id: `k${o}_${t}_${i}`,
          position,
          value: value(i, o),
          handles: [0.5, 1, 0.5, 0],
          connectedRight: i < keysPerTrack - 1,
          type: 'bezier',
        })
      }
      trackData[trackId] = {
        type: 'BasicKeyframedTrack',
        __debugName: `${objectKey(o)}:${path.join('.')}`,
        keyframes,
      }
    })
    tracksByObject[objectKey(o)] = {trackIdByPropPath, trackData}
  }

  return {
    sheetsById: {
      Stress: {
        staticOverrides: {byObject: {}},
        sequence: {
          type: 'PositionalSequence',
          length,
          subUnitsPerUnit: 60,
          tracksByObject,
        },
      },
    },
    definitionVersion: '0.4.0',
    revisionHistory: [],
  }
}

const project = getProject('Sequencer stress', {state: buildState()})
const sheet = project.sheet('Stress')

const stage = document.getElementById('stage')!
for (let o = 0; o < objectCount; o++) {
  const obj = sheet.object(objectKey(o), objectConfig)
  const el = document.createElement('div')
  el.className = 'item'
  stage.appendChild(el)
  obj.onValuesChange((v) => {
    el.style.transform = `translate3d(${v.pos.x}px, ${v.pos.y}px, ${v.pos.z}px) rotate(${v.rotation.z}deg) scale(${v.scale})`
    el.style.opacity = String(v.visible ? v.opacity : 0)
    el.style.background = `rgba(${v.color.r * 255}, ${v.color.g * 255}, ${
      v.color.b * 255
    }, ${v.color.a})`
  })
}

void project.ready.then(() => {
  if (params.has('play')) {
    void sheet.sequence.play({iterationCount: Infinity})
  }
})

// For measuring from the console or veamos.
Object.assign(window, {stressSheet: sheet, stressProject: project})

function clampInt(
  raw: string | null,
  fallback: number,
  min: number,
  max: number,
) {
  const n = raw === null ? NaN : parseInt(raw, 10)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
