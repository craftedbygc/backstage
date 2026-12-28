import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import {getPathSampler, rotationOf} from './createPathSampler'
import {
  addLookKey,
  addPointAt,
  addPointAtTime,
  bendPath,
  extendPath,
  handlesOf,
  hasSameShape,
  holdPoint,
  listLookKeys,
  moveHandle,
  moveLookKey,
  moveLookSpan,
  relaxPath,
  removePoint,
  retimePoint,
  withShapeOf,
} from './editPath'
import {fitPath} from './fitPath'
import {applyPathChanges} from './mergePaths'
import {isPathValue, toPathValue} from './pathValue'
import type {PathInput, PathValue, Vec3} from './pathValue'
import {distanceBetween} from './vec3'

const line: Vec3[] = [
  [1, 1.7, 21],
  [0, 1.8, 11],
  [-6.5, 3.2, 4.5],
  [-6.5, 5, -4.5],
  [1.5, 4, -8.5],
]
const pathOf = (input: Partial<PathInput> = {}): PathValue =>
  toPathValue({points: line, ...input})!

/** The most that `read` moves in any of `steps` steps over the clip. */
function biggestStep(read: (t: number) => number[], steps = 4000) {
  let max = 0
  let last = read(0)
  for (let i = 1; i <= steps; i++) {
    const now = read(i / steps)
    max = Math.max(max, Math.hypot(...now.map((v, c) => v - last[c])))
    last = now
  }
  return max
}

/** The biggest turn of the view in one step, in degrees. */
function biggestTurn(path: PathValue, steps = 2000) {
  const sampler = getPathSampler(path)
  let max = 0
  let last: number[] | undefined
  for (let i = 0; i <= steps; i++) {
    const {yaw, pitch} = sampler.lookAt(i / steps)
    const d = [
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ]
    if (last) {
      const cos = d.reduce((sum, v, c) => sum + v * last![c], 0)
      max = Math.max(max, Math.acos(Math.min(1, cos)))
    }
    last = d
  }
  return (max * 180) / Math.PI
}

describe('toPathValue', () => {
  it('fills in everything a short path leaves out', () => {
    const path = pathOf()
    expect(path).toEqual({
      type: 'path',
      closed: false,
      timing: 'points',
      easeIn: 0.25,
      easeOut: 0.25,
      lean: 0,
      points: line.map((pos, i) => ({id: `p${i + 1}`, pos})),
      look: [],
    })
    expect(isPathValue(path)).toBe(true)
    expect(toPathValue(path)).toEqual(path)
  })

  it('reads shorthands of look keys, and points by index', () => {
    expect(
      pathOf({look: [{to: 'ahead'}, {after: 2, k: 0.5, to: [0, 1, 0]}]}).look,
    ).toEqual([
      {id: 'k1', after: 'p1', k: 0, to: {type: 'ahead'}},
      {id: 'k2', after: 'p3', k: 0.5, to: {type: 'point', pos: [0, 1, 0]}},
    ])
  })

  it('drops what makes no sense and keeps ids unique', () => {
    const path = toPathValue({
      points: [
        {id: 'a', pos: [0, 0, 0]},
        {id: 'a', pos: [1, 0, 0], at: 7, hold: -1},
        {id: 'b', pos: [1, NaN, 0]},
        [2, 0, 0],
      ],
      look: [{to: {type: 'object'}}, {to: {type: 'object', key: 'Box'}}],
    })!
    expect(path.points).toEqual([
      {id: 'a', pos: [0, 0, 0]},
      {id: 'p2', pos: [1, 0, 0], at: 1},
      {id: 'p4', pos: [2, 0, 0]},
    ])
    expect(path.look).toHaveLength(1)
  })

  it('needs two points', () => {
    expect(toPathValue({points: [[0, 0, 0]]})).toBeUndefined()
    expect(toPathValue({})).toBeUndefined()
    expect(toPathValue('path')).toBeUndefined()
  })
})

describe('the line', () => {
  it('goes through every point, and its length is measured right', () => {
    const {curve} = getPathSampler(pathOf())
    line.forEach((pos, i) => {
      expect(
        distanceBetween(curve.positionAt(curve.distances[i]), pos),
      ).toBeLessThan(1e-6)
    })
    let length = 0
    const n = 20000
    for (let i = 1; i <= n; i++) {
      length += distanceBetween(
        curve.positionAt((curve.length * i) / n),
        curve.positionAt((curve.length * (i - 1)) / n),
      )
    }
    expect(length).toBeCloseTo(curve.length, 3)
  })

  it('is as long as a circle when its points are on one', () => {
    const points = Array.from({length: 8}, (_, i): Vec3 => {
      const a = (i / 8) * 2 * Math.PI
      return [Math.cos(a), 0, Math.sin(a)]
    })
    const {curve} = getPathSampler(pathOf({points, closed: true}))
    expect(curve.length).toBeCloseTo(2 * Math.PI, 2)
    expect(
      distanceBetween(curve.positionAt(curve.length), points[0]),
    ).toBeLessThan(1e-6)
  })

  it('copes with points in the same place', () => {
    const {positionAt, lookAt} = getPathSampler(
      pathOf({points: [line[0], line[0], line[0]]}),
    )
    for (const t of [0, 0.5, 1]) {
      expect(distanceBetween(positionAt(t), line[0])).toBeLessThan(1e-6)
      expect(Number.isFinite(lookAt(t).yaw)).toBe(true)
    }
  })
})

describe('its times', () => {
  it('keeps one speed when nothing is set', () => {
    const {timing, curve} = getPathSampler(pathOf({easeIn: 0, easeOut: 0}))
    for (const t of [0, 0.1, 0.33, 0.5, 0.9, 1]) {
      expect(timing.distanceAt(t)).toBeCloseTo(t * curve.length, 6)
      expect(timing.speedAt(t)).toBeCloseTo(curve.length, 4)
    }
  })

  it('is at a point at the time it has, whatever the easing', () => {
    for (const ease of [0, 0.25, 0.6]) {
      const path = pathOf({
        easeIn: ease,
        easeOut: ease,
        points: line.map((pos, i) => (i === 1 ? {pos, at: 0.6} : {pos})),
      })
      const {timing, curve} = getPathSampler(path)
      expect(timing.stops[1].arrive).toBeCloseTo(0.6, 6)
      expect(timing.distanceAt(0.6)).toBeCloseTo(curve.distances[1], 5)
    }
  })

  it('waits at a point, and slows down for it', () => {
    const path = pathOf({
      points: line.map((pos, i) =>
        i === 2 ? {pos, at: 0.4, hold: 0.2} : {pos},
      ),
    })
    const {timing, positionAt} = getPathSampler(path)
    for (const t of [0.4, 0.5, 0.5999]) {
      expect(distanceBetween(positionAt(t), line[2])).toBeLessThan(1e-4)
    }
    expect(timing.speedAt(0.5)).toBe(0)
    expect(timing.speedAt(0.399)).toBeLessThan(3)
    expect(timing.speedAt(0.3)).toBeGreaterThan(10)
    expect(timing.stops[2]).toEqual({
      arrive: expect.closeTo(0.4, 6),
      leave: expect.closeTo(0.6, 6),
    })
  })

  it('waits at the first and last points', () => {
    const path = pathOf({
      points: line.map((pos, i) =>
        i === 0 || i === 4 ? {pos, hold: 0.1} : {pos},
      ),
    })
    const {positionAt} = getPathSampler(path)
    expect(distanceBetween(positionAt(0.099), line[0])).toBeLessThan(1e-4)
    expect(distanceBetween(positionAt(0.901), line[4])).toBeLessThan(1e-4)
    expect(distanceBetween(positionAt(0.2), line[0])).toBeGreaterThan(0.1)
  })

  it('never goes back or jumps, with any times', () => {
    let seed = 1
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let n = 0; n < 60; n++) {
      const path = pathOf({
        closed: n % 3 === 0,
        easeIn: random(),
        easeOut: random(),
        points: line.map((pos) => ({
          pos,
          ...(random() > 0.4 ? {at: random()} : {}),
          ...(random() > 0.7 ? {hold: random() * 0.5} : {}),
        })),
      })
      const {timing, curve} = getPathSampler(path)
      let last = 0
      for (let i = 0; i <= 500; i++) {
        const d = timing.distanceAt(i / 500)
        expect(d).toBeGreaterThanOrEqual(last - 1e-6)
        last = d
      }
      expect(timing.distanceAt(0)).toBeCloseTo(0, 6)
      expect(last).toBeCloseTo(curve.length, 5)
      timing.stops.forEach(({arrive}, i) => {
        if (i > 0) expect(arrive).toBeGreaterThan(timing.stops[i - 1].leave)
      })
    }
  })

  it('has the speed that its distances say', () => {
    const {timing} = getPathSampler(
      pathOf({
        points: line.map((pos, i) => (i === 2 ? {pos, at: 0.7} : {pos})),
      }),
    )
    for (const t of [0.05, 0.3, 0.55, 0.8, 0.97]) {
      const measured =
        (timing.distanceAt(t + 1e-5) - timing.distanceAt(t - 1e-5)) / 2e-5
      expect(timing.speedAt(t)).toBeCloseTo(measured, 1)
    }
  })

  it('ignores the times of its points when it is even', () => {
    const points = line.map((pos, i) =>
      i === 2 ? {pos, at: 0.1, hold: 0.3} : {pos},
    )
    const even = getPathSampler(
      pathOf({points, timing: 'even', easeIn: 0, easeOut: 0}),
    )
    expect(even.timing.speedAt(0.2)).toBeCloseTo(even.curve.length, 4)
  })

  it('finds the time of a distance', () => {
    const {timing, curve} = getPathSampler(pathOf())
    const t = timing.timeAt(curve.distances[2])
    expect(t).toBeCloseTo(timing.stops[2].arrive, 5)
  })
})

describe('its look', () => {
  it('looks along the path without keys', () => {
    const straight = pathOf({
      points: [
        [0, 0, 0],
        [0, 0, -10],
      ],
    })
    const {yaw, pitch, roll} = getPathSampler(straight).lookAt(0.5)
    expect([yaw, pitch, roll].map((v) => v + 0)).toEqual([
      expect.closeTo(0, 6),
      expect.closeTo(0, 6),
      0,
    ])
  })

  it('looks at a place, and at an object where it is', () => {
    const path = pathOf({
      look: [{to: {type: 'object', key: 'Box'}}],
    })
    const {lookAt, positionAt} = getPathSampler(path)
    const position = positionAt(0.4)
    const box: Vec3 = [3, 2, 1]
    const {yaw, pitch} = lookAt(0.4, (key) => (key === 'Box' ? box : undefined))
    const size = distanceBetween(box, position)
    expect(-Math.sin(yaw) * Math.cos(pitch)).toBeCloseTo(
      (box[0] - position[0]) / size,
      6,
    )
    expect(Math.sin(pitch)).toBeCloseTo((box[1] - position[1]) / size, 6)
  })

  it('turns smoothly from looking ahead to looking at a place', () => {
    const path = pathOf({
      look: [{to: 'ahead'}, {after: 1, to: 'ahead'}, {after: 2, to: [0, 1, 0]}],
    })
    // 2000 steps: no more than 0.6 degrees in any of them
    expect(biggestTurn(path)).toBeLessThan(0.6)
  })

  it('turns the way it is told to', () => {
    const turn = (way?: 'left' | 'right') => {
      const {lookAt} = getPathSampler(
        pathOf({
          points: [
            [0, 0, 0],
            [0, 0, -10],
          ],
          look: [
            {to: {type: 'angle', yaw: 0, pitch: 0}, turn: way},
            {after: 1, to: {type: 'angle', yaw: 1, pitch: 0}},
          ],
        }),
      )
      return lookAt(0.5).yaw
    }
    expect(turn()).toBeCloseTo(0.5)
    expect(turn('left')).toBeCloseTo(0.5)
    expect(turn('right')).toBeCloseTo((1 - 2 * Math.PI) / 2)
  })

  it('comes back to its first look on a closed path', () => {
    const path = pathOf({
      closed: true,
      easeIn: 0,
      easeOut: 0,
      look: [{to: [0, 1, 0]}, {after: 2, to: 'ahead'}],
    })
    const {lookAt} = getPathSampler(path)
    const start = rotationOf(lookAt(0), true)
    const end = rotationOf(lookAt(1), true)
    end.forEach((v, i) => expect(v).toBeCloseTo(start[i], 4))
    expect(biggestTurn(path)).toBeLessThan(1)
  })

  it('keeps looking at its target up to the last point of a closed path', () => {
    const place: [number, number, number] = [0, 1, 0]
    const keys = getPathSampler(
      pathOf({closed: true, look: [{to: 'ahead'}, {after: 1, to: place}]}),
    )
    const always = getPathSampler(pathOf({closed: true, look: [{to: place}]}))
    const {stops} = keys.timing
    const first = stops[1].arrive
    const last = stops[line.length - 1].leave
    expect(last).toBeLessThan(1)
    for (const part of [0, 0.3, 0.6, 1]) {
      const t = first + (last - first) * part
      const expected = rotationOf(always.lookAt(t), true)
      rotationOf(keys.lookAt(t), true).forEach((v, i) =>
        expect(v).toBeCloseTo(expected[i], 4),
      )
    }
  })

  it('does not change its side when an object moves during the turn', () => {
    const path = pathOf({
      points: [
        [0, 0, 0],
        [0, 0, -0.001],
      ],
      look: [
        {to: {type: 'angle', yaw: 0, pitch: 0}},
        {after: 1, to: {type: 'object', key: 'Drone'}},
      ],
    })
    const {lookAt} = getPathSampler(path)
    // The drone flies past right behind the camera
    const yaws = Array.from({length: 201}, (_, i) => {
      const angle = Math.PI - 0.4 + (i / 200) * 0.8
      return lookAt(i / 200, () => [
        -Math.sin(angle) * 5,
        0,
        -Math.cos(angle) * 5,
      ]).yaw
    })
    // A whole turn more or less is the same direction
    const steps = yaws
      .slice(1)
      .map((v, i) => Math.abs(2 * Math.sin((v - yaws[i]) / 2)))
    expect(Math.max(...steps)).toBeLessThan(0.1)
  })

  it('leans into corners, and not when it stands still', () => {
    const path = pathOf({lean: 1})
    const level = pathOf({lean: 0})
    const time = getPathSampler(path).timing.stops[2].arrive
    expect(getPathSampler(level).lookAt(time).roll).toBe(0)
    // Its third point is a corner to the right
    expect(getPathSampler(path).lookAt(time).roll).toBeLessThan(-0.05)
    expect(getPathSampler(path).lookAt(0).roll).toBeCloseTo(0)
    expect(
      biggestStep((t) => [getPathSampler(path).lookAt(t).roll]),
    ).toBeLessThan(0.01)
  })
})

describe('rotationOf', () => {
  const front = ([x, y]: Vec3, z: 1 | -1): Vec3 => [
    // The third column of three's XYZ matrix
    z * Math.sin(y),
    z * -Math.sin(x) * Math.cos(y),
    z * Math.cos(x) * Math.cos(y),
  ]

  it('points the front of cameras and other objects the same way', () => {
    for (const [yaw, pitch] of [
      [0.4, 0.3],
      [2.5, -1],
      [-3, 0.9],
    ]) {
      const expected = [
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      ].map((v) => expect.closeTo(v, 6))
      const direction = {yaw, pitch, roll: 0.2}
      expect(front(rotationOf(direction, true), -1)).toEqual(expected)
      expect(front(rotationOf(direction, false), 1)).toEqual(expected)
    }
  })
})

describe('edits', () => {
  it('bends the line through a place', () => {
    const path = pathOf()
    const {curve} = getPathSampler(path)
    const place = curve.place(curve.length * 0.4)
    const to: Vec3 = [-9, 6, 9]
    const bent = bendPath(path, place, to)
    const {segments} = getPathSampler(bent).curve
    const [a, b, c, d] = segments[place.segment]
    const {k} = place
    const q = 1 - k
    const now = a.map(
      (_, i) =>
        q ** 3 * a[i] +
        3 * q * q * k * b[i] +
        3 * q * k * k * c[i] +
        k ** 3 * d[i],
    ) as Vec3
    expect(distanceBetween(now, to)).toBeLessThan(1e-3)
    expect(bent.points[0]).toEqual(path.points[0])
    expect(bent.points[4]).toEqual(path.points[4])
  })

  it('adds a point without moving the line much or the look at all', () => {
    const path = pathOf({
      look: [{to: 'ahead'}, {after: 1, k: 0.8, to: [0, 0, 0]}],
    })
    const before = getPathSampler(path)
    const {path: next, id} = addPointAt(path, before.curve.length * 0.35)
    const after = getPathSampler(next)
    expect(next.points).toHaveLength(6)
    expect(next.points[2].id).toBe(id)
    for (let i = 0; i <= 10; i++) {
      expect(
        distanceBetween(
          after.curve.positionAt((after.curve.length * i) / 10),
          before.curve.positionAt((before.curve.length * i) / 10),
        ),
      ).toBeLessThan(before.curve.length * 0.02)
    }
    expect(listLookKeys(next)[1].time).toBeCloseTo(
      listLookKeys(path)[1].time,
      3,
    )
  })

  it('adds a point that is reached at the given time', () => {
    for (const time of [0.05, 0.12, 0.5, 0.93]) {
      const {path, id} = addPointAtTime(pathOf(), time)
      const i = path.points.findIndex((p) => p.id === id)
      const {stops} = getPathSampler(path).timing
      expect(stops[i].arrive).toBeCloseTo(time, 3)
    }
    const even = addPointAtTime(pathOf({timing: 'even'}), 0.5).path
    expect(even.points.every((p) => p.at === undefined)).toBe(true)
  })

  it('goes on past an end, and removes points but the last two', () => {
    const {path, id} = extendPath(pathOf(), 'end')
    expect(path.points[5].id).toBe(id)
    const back = extendPath(path, 'start').path
    expect(back.points).toHaveLength(7)
    let few = back
    for (const {id: point} of back.points) few = removePoint(few, point)
    expect(few.points).toHaveLength(2)
  })

  it('retimes one point and leaves all others where they are', () => {
    const path = pathOf()
    const before = getPathSampler(path).timing.stops.map((s) => s.arrive)
    const next = retimePoint(path, 'p3', before[2] + 0.1)
    const after = getPathSampler(next).timing.stops.map((s) => s.arrive)
    expect(after[2]).toBeCloseTo(before[2] + 0.1, 3)
    for (const i of [0, 1, 3, 4]) expect(after[i]).toBeCloseTo(before[i], 3)
    // Not past its neighbours
    const far = getPathSampler(retimePoint(path, 'p3', 1)).timing.stops
    expect(far[2].arrive).toBeLessThan(far[3].arrive)
    expect(retimePoint(path, 'p1', 0.5)).toBe(path)
  })

  it('makes a point wait and leaves all others where they are', () => {
    const path = pathOf()
    const before = getPathSampler(path).timing.stops.map((s) => s.arrive)
    const next = holdPoint(path, 'p3', 0.1)
    const {stops} = getPathSampler(next).timing
    stops.forEach((s, i) => expect(s.arrive).toBeCloseTo(before[i], 3))
    expect(stops[2].leave - stops[2].arrive).toBeCloseTo(0.1, 3)
    expect(holdPoint(next, 'p3', 0).points[2].hold).toBeUndefined()
    const {stops: end} = getPathSampler(holdPoint(path, 'p5', 0.1)).timing
    expect(end[4].arrive).toBeCloseTo(0.9, 3)
  })

  it('moves look keys along with the points they come after', () => {
    const added = addLookKey(pathOf(), 0.5, {type: 'point', pos: [0, 0, 0]})
    expect(added.path.look).toHaveLength(2)
    expect(listLookKeys(added.path)[1].time).toBeCloseTo(0.5, 3)
    const moved = moveLookKey(added.path, added.id, 0.75)
    expect(listLookKeys(moved)[1].time).toBeCloseTo(0.75, 3)

    const {after} = moved.look[1]
    const i = moved.points.findIndex((p) => p.id === after)
    const {stops} = getPathSampler(moved).timing
    const later = retimePoint(moved, after, stops[i].arrive + 0.05)
    expect(listLookKeys(later)[1].time).toBeGreaterThan(0.75)
  })

  it('moves two look keys together, up to the ones around them', () => {
    let path = pathOf()
    const ids = [0.3, 0.5, 0.8].map((time) => {
      const added = addLookKey(path, time, {type: 'point', pos: [0, 0, 0]})
      path = added.path
      return added.id
    })
    const times = (value: PathValue) =>
      listLookKeys(value).map(({time}) => +time.toFixed(2))
    expect(times(path)).toEqual([0, 0.3, 0.5, 0.8])
    expect(times(moveLookSpan(path, ids[0], 0.1))).toEqual([0, 0.4, 0.6, 0.8])
    expect(times(moveLookSpan(path, ids[0], 1))).toEqual([0, 0.6, 0.8, 0.8])
    expect(times(moveLookSpan(path, ids[0], -1))).toEqual([0, 0, 0.2, 0.8])
    expect(times(moveLookSpan(path, ids[1], 1))).toEqual([0, 0.3, 0.7, 1])
    // The last one has no key after it
    expect(moveLookSpan(path, ids[2], -0.1)).toBe(path)
  })

  it('mirrors the other handle, unless told not to', () => {
    const path = pathOf()
    const before = handlesOf(path, 'p3')
    const next = moveHandle(path, 'p3', 'out', [0, 2, 0])
    expect(next.points[2].out).toEqual([0, 2, 0])
    expect(next.points[2].in![1]).toBeCloseTo(-Math.hypot(...before.in!), 3)
    const alone = moveHandle(path, 'p3', 'out', [0, 2, 0], true)
    expect(alone.points[2].in![0]).toBeCloseTo(before.in![0], 3)
    expect(handlesOf(next, 'p3').out![1]).toBeCloseTo(2, 3)
    expect(handlesOf(path, 'p1').in).toBeUndefined()
  })

  it('evens a line out', () => {
    const path = pathOf()
    const relaxed = relaxPath(path)
    expect(getPathSampler(relaxed).curve.length).toBeLessThan(
      getPathSampler(path).curve.length,
    )
    expect(relaxed.points[0]).toEqual(path.points[0])
  })

  it('takes a new line and keeps the times and the look', () => {
    const mine = addLookKey(
      holdPoint(retimePoint(pathOf(), 'p3', 0.6), 'p3', 0.05),
      0.6,
      {type: 'point', pos: [0, 0, 0]},
    ).path
    const moved = pathOf({
      points: line.map(([x, y, z]) => [x + 1, y, z] as Vec3),
    })
    const same = withShapeOf(mine, moved)
    expect(hasSameShape(same, moved)).toBe(true)
    expect(same.points[2]).toMatchObject({at: 0.6, hold: 0.05})
    expect(same.look).toEqual(mine.look)

    const more = withShapeOf(
      mine,
      pathOf({points: [line[0], [0, 1.7, 16], ...line.slice(1)]}),
    )
    expect(more.points[3]).toMatchObject({at: 0.6, hold: 0.05})
    expect(more.look).toHaveLength(2)
  })
})

describe('fitPath', () => {
  const recorded = (path: PathValue, frames = 240) => {
    const {positionAt, lookAt} = getPathSampler(path)
    const times = Array.from({length: frames}, (_, i) => i / 24)
    const at = times.map((_, i) => i / (frames - 1))
    return {
      times,
      positions: at.map(positionAt),
      directions: at.map((t): Vec3 => {
        const {yaw, pitch} = lookAt(t)
        return [
          -Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        ]
      }),
    }
  }

  it('finds few points that follow a recorded move', () => {
    const original = pathOf({look: [{to: [0, 1, 0]}]})
    const move = recorded(original)
    const fit = fitPath(move)!
    expect(fit.points.length).toBeLessThan(13)
    const {positionAt, curve} = getPathSampler(fit)
    move.positions.forEach((p, i) => {
      expect(distanceBetween(positionAt(i / 239), p)).toBeLessThan(
        curve.length * 0.013,
      )
    })
    expect(fit.look).toHaveLength(1)
    expect(fit.look[0].to).toMatchObject({type: 'point'})
    expect(fitPath(move)).toEqual(fit)
  })

  it('keeps the angles when it looks at no one place', () => {
    const original = pathOf()
    const move = recorded(original)
    const fit = fitPath(move)!
    expect(fit.look.length).toBeGreaterThan(1)
    const a = getPathSampler(fit)
    const b = getPathSampler(original)
    for (let i = 0; i <= 20; i++) {
      const off = a.lookAt(i / 20).yaw - b.lookAt(i / 20).yaw
      expect(Math.abs(Math.sin(off))).toBeLessThan(0.03)
    }
  })

  it('gives nothing for a camera that never moves', () => {
    expect(
      fitPath({times: [0, 1], positions: [line[0], line[0]]}),
    ).toBeUndefined()
  })
})

describe('applyPathChanges', () => {
  it('makes only what changed in the other version', () => {
    const base = pathOf()
    const next = retimePoint(addPointAt(base, 8).path, 'p4', 0.9)
    const onto = {...removePoint(base, 'p2'), lean: 1}
    const merged = applyPathChanges(base, next, onto)
    expect(merged.lean).toBe(1)
    expect(merged.points.map((p) => p.id)).toEqual([
      'p1',
      next.points[1].id,
      'p3',
      'p4',
      'p5',
    ])
    expect(merged.points[3].at).toBe(next.points[4].at)
  })
})

describe('as a prop value', () => {
  it('replaces the value underneath whole', () => {
    const base = pathOf()
    const override = pathOf({points: line.slice(0, 3)})
    const merged = deepMergeWithCache(
      {a: {path: base, n: 1}},
      {a: {path: override}},
      new WeakMap(),
    )
    expect(merged).toEqual({a: {path: override, n: 1}})
    expect((merged as {a: {path: unknown}}).a.path).toBe(override)
  })
})
