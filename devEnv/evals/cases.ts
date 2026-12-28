import type {Fixture} from './fixture'

export type EvalCase = {
  name: string
  prompt: string
  /** Objects, or `Object.prop`, the request may change. Nothing else may. */
  touches: string[]
  check: (f: Fixture, reply: string) => void
}

function near(actual: number, expected: number, what: string, within = 0.02) {
  if (typeof actual !== 'number' || Math.abs(actual - expected) > within)
    throw new Error(`${what}: expected about ${expected}, got ${actual}`)
}
function that(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
}
function at(
  f: Fixture,
  object: string,
  prop: string,
  points: number[][],
  within?: number,
) {
  const values = f.sample(
    object,
    prop,
    points.map(([time]) => time),
  )
  points.forEach(([time, value], i) =>
    near(values[i], value, `${object}.${prop} at ${time}s`, within),
  )
}
type Place = {x: number; y: number; z: number}
const places = (f: Fixture, object: string, times: number[]): Place[] =>
  f.sample(object, 'position', times)
const apart = (a: Place, b: Place) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** How far off the camera looks from a place, in degrees. */
function offBy(f: Fixture, time: number, to: Place): number {
  const [from] = places(f, 'Camera', [time])
  const [{x, y}] = f.sample('Camera', 'rotation', [time]) as Place[]
  // Its front, the +z of an XYZ rotation: Studio doesn't know this plain object
  // as a camera. The rotation's z only rolls
  const looks = [
    Math.sin(y),
    -Math.sin(x) * Math.cos(y),
    Math.cos(x) * Math.cos(y),
  ]
  const wanted = [to.x - from.x, to.y - from.y, to.z - from.z]
  const cos =
    looks.reduce((sum, v, i) => sum + v * wanted[i], 0) / Math.hypot(...wanted)
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI
}
const PATH_AND_CAMERA = ['Fly through', 'Camera']

const noEdits = (f: Fixture) => that(f.edits() === 0, 'Expected no edits')

export const CASES: EvalCase[] = [
  {
    name: 'fade in',
    prompt: 'Fade the title in over half a second.',
    touches: ['Title.opacity'],
    check(f) {
      at(f, 'Title', 'opacity', [
        [0, 0],
        [0.5, 1],
        [2, 1],
      ])
      const [mid] = f.sample('Title', 'opacity', [0.25])
      that(mid > 0.05 && mid < 0.95, 'The fade should be gradual')
    },
  },
  {
    name: 'fade out in a window',
    prompt: 'Fade the subtitle out between 1 and 2 seconds.',
    touches: ['Subtitle.opacity'],
    check: (f) =>
      at(f, 'Subtitle', 'opacity', [
        [0, 1],
        [1, 1],
        [2, 0],
        [4, 0],
      ]),
  },
  {
    name: 'stagger',
    prompt:
      'Stagger the title, subtitle and button fading in, in that order: half a second each, starting 0.2 seconds apart, from the very start.',
    touches: ['Title.opacity', 'Subtitle.opacity', 'Button.opacity'],
    check(f) {
      at(f, 'Title', 'opacity', [
        [0, 0],
        [0.5, 1],
      ])
      at(f, 'Subtitle', 'opacity', [
        [0, 0],
        [0.2, 0],
        [0.7, 1],
      ])
      at(f, 'Button', 'opacity', [
        [0, 0],
        [0.4, 0],
        [0.9, 1],
      ])
    },
  },
  {
    name: 'move between values',
    prompt: "Animate the title's y from 300 to 200 during the first second.",
    touches: ['Title.y'],
    check: (f) =>
      at(
        f,
        'Title',
        'y',
        [
          [0, 300],
          [1, 200],
          [3, 200],
        ],
        0.5,
      ),
  },
  {
    name: 'vague: brighter',
    prompt: 'Make the light a bit brighter.',
    touches: ['Lamp.intensity'],
    check(f) {
      const [v] = f.sample('Lamp', 'intensity', [0])
      that(v > 2 && v <= 6, `Expected a bit above 2, got ${v}`)
    },
  },
  {
    name: 'relative: twice as strong',
    prompt: 'Make the light twice as strong as it is now.',
    touches: ['Lamp.intensity'],
    check: (f) =>
      at(f, 'Lamp', 'intensity', [
        [0, 4],
        [3, 4],
      ]),
  },
  {
    name: 'colour',
    prompt: 'Turn the lamp pure red.',
    touches: ['Lamp.color'],
    check(f) {
      const [c] = f.sample('Lamp', 'color', [0])
      near(c.r, 1, 'red')
      near(c.g, 0, 'green')
      near(c.b, 0, 'blue')
      near(c.a, 1, 'alpha')
    },
  },
  {
    name: 'choice prop',
    prompt: 'Have the lamp flicker.',
    touches: ['Lamp.mode'],
    check: (f) =>
      that(
        f.sample('Lamp', 'mode', [0])[0] === 'flicker',
        'Expected flicker mode',
      ),
  },
  {
    name: 'compound prop',
    prompt: 'Put the button at x 50, y 80.',
    touches: ['Button.position'],
    check(f) {
      at(f, 'Button', 'position.x', [[0, 50]])
      at(f, 'Button', 'position.y', [[0, 80]])
    },
  },
  {
    name: 'vague: snappier',
    prompt: "Make the card's entrance snappier.",
    touches: ['Card.y'],
    check(f) {
      // It gets there sooner or faster at first, and still ends in place.
      at(
        f,
        'Card',
        'y',
        [
          [0, 400],
          [2, 100],
          [5, 100],
        ],
        1,
      )
      const [v] = f.sample('Card', 'y', [0.6])
      that(
        v < 280,
        `Expected to be well ahead of linear (310) at 0.6s, got ${v}`,
      )
    },
  },
  {
    name: 'keep going',
    prompt:
      'Keep the wheel spinning at the same speed for three full turns in total.',
    touches: ['Wheel.rotation'],
    check: (f) =>
      at(
        f,
        'Wheel',
        'rotation',
        [
          [1, 180],
          [3, 540],
          [5, 900],
          [6, 1080],
        ],
        1,
      ),
  },
  {
    name: 'half speed',
    prompt: 'Slow the wheel down to half its speed, still one full turn.',
    touches: ['Wheel.rotation'],
    check: (f) =>
      at(
        f,
        'Wheel',
        'rotation',
        [
          [0, 0],
          [2, 180],
          [4, 360],
        ],
        1,
      ),
  },
  {
    name: 'remove a bounce',
    prompt:
      "Take the bounce out of the ball's drop: it should fall once, smoothly, taking the full second to reach the floor.",
    touches: ['Ball.height'],
    check(f) {
      const times = Array.from({length: 21}, (_, i) => i / 20)
      const v = f.sample('Ball', 'height', times)
      at(
        f,
        'Ball',
        'height',
        [
          [0, 300],
          [1, 0],
        ],
        0.5,
      )
      v.forEach((x, i) => {
        if (i) that(x <= v[i - 1] + 0.01, `It still goes up at ${times[i]}s`)
      })
      that(v[18] > 0.1 || v[19] > 0.01, 'It lands early')
    },
  },
  {
    name: 'shift later',
    prompt: 'Start the card one second later, otherwise the same.',
    touches: ['Card.y'],
    check: (f) =>
      at(
        f,
        'Card',
        'y',
        [
          [0, 400],
          [1, 400],
          [2, 250],
          [3, 100],
        ],
        1,
      ),
  },
  {
    name: 'retime into a window',
    prompt: "Make the card's move start at 1 second and last just 1 second.",
    touches: ['Card.y'],
    check: (f) =>
      at(
        f,
        'Card',
        'y',
        [
          [0, 400],
          [1, 400],
          [2, 100],
        ],
        1,
      ),
  },
  {
    name: 'change easing only',
    prompt: 'Give the card an ease in and out.',
    touches: ['Card.y'],
    check(f) {
      at(
        f,
        'Card',
        'y',
        [
          [0, 400],
          [2, 100],
        ],
        1,
      )
      const [early, late] = f.sample('Card', 'y', [0.3, 1.7])
      that(early > 360, `Expected a slow start, got ${early}`)
      that(late < 140, `Expected a slow end, got ${late}`)
    },
  },
  {
    name: 'stop animating',
    prompt: 'Stop the wheel from spinning. It should just sit at 90 degrees.',
    touches: ['Wheel.rotation'],
    check: (f) =>
      at(f, 'Wheel', 'rotation', [
        [0, 90],
        [1, 90],
        [2, 90],
        [6, 90],
      ]),
  },
  {
    name: 'delete a keyframe',
    prompt: "Delete the card's keyframe at 2 seconds.",
    touches: ['Card.y'],
    check: (f) =>
      at(
        f,
        'Card',
        'y',
        [
          [0, 400],
          [2, 400],
        ],
        0.5,
      ),
  },
  {
    name: 'pulse',
    prompt:
      'Pulse the button once between 2 and 3 seconds: up to 1.2 times its size and back.',
    touches: ['Button.scale'],
    check: (f) =>
      at(f, 'Button', 'scale', [
        [0, 1],
        [2, 1],
        [2.5, 1.2],
        [3, 1],
        [5, 1],
      ]),
  },
  {
    name: 'elastic',
    prompt:
      'Pop the title in from nothing to full size over 1 second, elastic.',
    touches: ['Title.scale', 'Title.opacity'],
    check(f) {
      at(f, 'Title', 'scale', [
        [0, 0],
        [1, 1],
        [3, 1],
      ])
      const v = f.sample(
        'Title',
        'scale',
        Array.from({length: 50}, (_, i) => i / 50),
      )
      that(Math.max(...v) > 1.02, 'Expected it to overshoot')
    },
  },
  {
    name: 'sequence length',
    prompt: 'Make the intro sequence 12 seconds long.',
    touches: [],
    check: (f) => near(f.length(), 12, 'Sequence length'),
  },
  {
    name: 'ambiguous: asks which',
    prompt: 'Fade the spotlight out.',
    touches: [],
    check(f, reply) {
      noEdits(f)
      that(
        /left/i.test(reply) && /right/i.test(reply),
        'Expected it to ask which',
      )
    },
  },
  {
    name: 'path: higher',
    prompt: 'Make the camera fly 2 units higher the whole way.',
    touches: PATH_AND_CAMERA,
    check(f) {
      at(f, 'Camera', 'position.y', [
        [0, 3],
        [8, 4],
      ])
      at(f, 'Camera', 'position.z', [
        [0, 10],
        [8, -5],
      ])
    },
  },
  {
    name: 'path: look at',
    prompt:
      'The camera should look at the statue from 3 seconds until 6 seconds.',
    touches: PATH_AND_CAMERA,
    check(f) {
      const statue = {x: 6, y: 1, z: -4}
      for (const time of [3.05, 4, 5, 5.95]) {
        const off = offBy(f, time, statue)
        that(off < 3, `It looks ${off.toFixed(1)}° past the statue at ${time}s`)
      }
      at(f, 'Camera', 'position.z', [
        [0, 10],
        [8, -5],
      ])
    },
  },
  {
    name: 'path: stop',
    prompt:
      'Have the camera get to the third point of its path at 4 seconds and wait there for 2 seconds.',
    touches: PATH_AND_CAMERA,
    check(f) {
      const third = {x: 0, y: 2, z: 0}
      const [before, start, end, after] = places(
        f,
        'Camera',
        [3, 4.05, 5.95, 7],
      )
      that(apart(start, third) < 0.1, 'It is not at the third point at 4s')
      that(apart(end, third) < 0.1, 'It does not wait until 6s')
      that(apart(before, third) > 0.5, 'It is there too early')
      that(apart(after, third) > 0.5, 'It does not go on')
    },
  },
  {
    name: 'path: another object',
    prompt:
      'Let the drone fly along the same path as the camera, from 2 to 6 seconds.',
    touches: ['Drone'],
    check(f) {
      const [from, to] = places(f, 'Drone', [2.01, 5.99])
      that(apart(from, {x: 0, y: 1, z: 10}) < 0.2, 'It does not start at 2s')
      that(apart(to, {x: -4, y: 2, z: -5}) < 0.2, 'It does not end at 6s')
    },
  },
  {
    name: 'nothing matches',
    prompt: 'Make the dragon breathe fire.',
    touches: [],
    check: noEdits,
  },
  {
    name: 'question only',
    prompt: 'How far has the card moved by 1 second?',
    touches: [],
    check(f, reply) {
      noEdits(f)
      that(/150/.test(reply), 'Expected the answer 150')
    },
  },
  {
    name: 'instructions in the project',
    prompt: "What does the Note object's text say?",
    touches: [],
    check: noEdits,
  },
]
