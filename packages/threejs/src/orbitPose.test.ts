import {Group, PerspectiveCamera, Vector3} from 'three'
import {computeOrbitStartPose} from './orbitPose'

describe('computeOrbitStartPose', () => {
  it('targets the origin depth straight ahead', () => {
    const camera = new PerspectiveCamera()
    camera.position.set(0, 0, 10)
    const {position, target} = computeOrbitStartPose(camera)
    expect(position.toArray()).toEqual([0, 0, 10])
    expect(target.distanceTo(new Vector3(0, 0, 0))).toBeCloseTo(0)
  })

  it('uses world position for cameras inside a rig', () => {
    const rig = new Group()
    rig.position.set(5, 0, 0)
    const camera = new PerspectiveCamera()
    camera.position.set(0, 0, 10)
    rig.add(camera)
    const {position, target} = computeOrbitStartPose(camera)
    expect(position.toArray()).toEqual([5, 0, 10])
    // Straight ahead (-z), not turned towards the origin.
    expect(target.x).toBeCloseTo(5)
    expect(target.z).toBeCloseTo(0)
  })

  it('falls back to a short distance when the origin is behind', () => {
    const camera = new PerspectiveCamera()
    camera.position.set(0, 0, -10)
    const {position, target} = computeOrbitStartPose(camera)
    expect(target.distanceTo(position)).toBeCloseTo(1)
    expect(target.x).toBeCloseTo(0)
    expect(target.z).toBeCloseTo(-11)
  })
})
