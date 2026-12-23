import {Object3D} from 'three'
import {getChangedComponents, snapshotTransform} from './persistObjectTransform'

describe('getChangedComponents', () => {
  it('returns only components that changed since the snapshot', () => {
    const object = new Object3D()
    object.position.set(1, 2, 3)
    object.rotation.set(0.1, 0.2, 0.3)
    const snapshot = snapshotTransform(object)

    object.position.x = 5
    object.scale.z = 2
    object.rotation.y += 1e-12 // below tolerance

    expect(getChangedComponents(snapshot, object)).toEqual({
      position: {x: 5},
      scale: {z: 2},
    })
  })

  it('is empty when nothing moved', () => {
    const object = new Object3D()
    expect(getChangedComponents(snapshotTransform(object), object)).toEqual({})
  })
})
