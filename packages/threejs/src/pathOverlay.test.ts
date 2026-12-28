import {PerspectiveCamera, Vector3} from 'three'
import {pickPath} from './pathOverlay'
import type {PathHandle} from './pathOverlay'

const size = {width: 200, height: 200}

function setup(handles: PathHandle[]) {
  const camera = new PerspectiveCamera(90, 1, 0.1, 100)
  camera.updateMatrixWorld()
  const line = Array.from({length: 21}, (_, i) => new Vector3(i - 10, 0, -10))
  const overlay = {
    handles: new Map([['a', handles]]),
    lines: new Map([['a', line]]),
  }
  // 10 units away, 1 unit is 10 px
  return (x: number, y: number) =>
    pickPath(overlay, camera, size, 100 + x * 10, 100 - y * 10)
}

describe('pickPath()', () => {
  const point: PathHandle = {type: 'point', id: 'p', at: new Vector3(3, 0, -10)}

  it('prefers a point over the line it is on', () => {
    const pick = setup([point])
    expect(pick(3.2, 0.2)?.handle).toBe(point)
    expect(pick(-5, 0.2)?.handle.type).toBe('line')
    expect(pick(-5, 3)).toBeUndefined()
  })

  it('takes the nearest handle, and none behind the camera', () => {
    const near: PathHandle = {
      type: 'handle',
      id: 'p',
      side: 'out',
      at: new Vector3(3.6, 0, -10),
    }
    const pick = setup([
      point,
      near,
      {type: 'look', id: 'k', at: new Vector3(0, 5, 10)},
    ])
    expect(pick(3.5, 0)?.handle).toBe(near)
    expect(pick(0, -5)).toBeUndefined()
  })
})
