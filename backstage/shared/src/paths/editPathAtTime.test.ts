import {getPathSampler} from './createPathSampler'
import {listLookKeys} from './editPath'
import {aimPathAt, movePathAt, targetLikeNow} from './editPathAtTime'
import {toPathValue} from './pathValue'
import type {Vec3} from './pathValue'
import {distanceBetween} from './vec3'

const nowhere = () => undefined
const path = toPathValue({
  points: [
    [1, 1.7, 21],
    [0, 1.8, 11],
    [-6.5, 3.2, 4.5],
    [-6.5, 5, -4.5],
    [1.5, 4, -8.5],
  ],
  look: [{to: [0, 1, 0]}],
})!

describe('movePathAt()', () => {
  it.each([0, 0.12, 0.5, 0.77, 1])('puts the path there at %d', (time) => {
    const from = getPathSampler(path).positionAt(time)
    const to: Vec3 = [from[0] + 1, from[1] + 0.5, from[2] - 0.7]
    const moved = movePathAt(path, time, to)
    expect(
      distanceBetween(getPathSampler(moved).positionAt(time), to),
    ).toBeLessThan(0.01)
    expect(moved.points).toHaveLength(path.points.length)
  })
})

describe('targetLikeNow()', () => {
  it.each(['point', 'angle'] as const)('a %s keeps the view', (type) => {
    const before = getPathSampler(path).lookAt(0.4)
    const to = targetLikeNow(type, path, 0.4, nowhere)
    expect(to.type).toBe(type)
    const look = [{...path.look[0], to}]
    const after = getPathSampler({...path, look}).lookAt(0.4)
    expect(Math.sin(after.yaw - before.yaw)).toBeCloseTo(0, 2)
    expect(after.pitch).toBeCloseTo(before.pitch, 2)
  })
})

describe('aimPathAt()', () => {
  const direction = {yaw: 0.3, pitch: -0.1, roll: 0}

  it('adds a look key where there is none', () => {
    const aimed = aimPathAt(path, 0.6, direction, nowhere)
    expect(listLookKeys(aimed.path)).toHaveLength(2)
    const now = getPathSampler(aimed.path).lookAt(0.6)
    expect(now.yaw).toBeCloseTo(0.3, 2)
    expect(now.pitch).toBeCloseTo(-0.1, 2)
  })

  it('changes the one that is there, and leaves it as far away', () => {
    const aimed = aimPathAt(path, 0, direction, nowhere)
    expect(aimed.id).toBe(path.look[0].id)
    expect(aimed.path.look).toHaveLength(1)
    const {to} = aimed.path.look[0]
    if (to.type !== 'point') throw new Error('Expected a point')
    expect(distanceBetween(to.pos, path.points[0].pos)).toBeCloseTo(
      distanceBetween([0, 1, 0], path.points[0].pos),
      1,
    )
  })
})
