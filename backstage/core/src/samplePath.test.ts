import {samplePath} from './samplePath'
import {path} from './propTypes'

const line = {
  points: [
    [0, 0, 0],
    [0, 0, -10],
  ] as Array<[number, number, number]>,
  easeIn: 0,
  easeOut: 0,
}

describe('samplePath()', () => {
  it('takes what types.path() takes, or its value', () => {
    for (const given of [line, path(line).default]) {
      const {position, rotation} = samplePath(given, 0.5)
      expect(position.z).toBeCloseTo(-5)
      expect(rotation.y).toBeCloseTo(0)
    }
    expect(samplePath(line, 2)).toEqual(samplePath(line, 1))
    expect(() => samplePath({points: []}, 0)).toThrow(/two points/)
  })

  it('looks at objects, and turns the front of anything but a camera', () => {
    const at = {...line, look: [{to: {type: 'object' as const, key: 'Statue'}}]}
    const positionOf = () => ({x: -5, y: 0, z: -5})
    expect(samplePath(at, 0.5, {positionOf}).rotation.y).toBeCloseTo(
      Math.PI / 2,
    )
    expect(
      samplePath(at, 0.5, {positionOf, isCamera: false}).rotation.y,
    ).toBeCloseTo(-Math.PI / 2)
    expect(samplePath(at, 0.5).rotation.y).toBeCloseTo(0)
  })
})
