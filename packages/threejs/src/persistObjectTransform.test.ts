import {Object3D} from 'three'
import {
  getChangedComponents,
  snapshotTransform,
  syncChangedComponents,
} from './persistObjectTransform'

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

describe('syncChangedComponents', () => {
  it('puts back what the sheet object did not take', () => {
    const object = new Object3D()
    object.position.set(5, 6, 7)
    const position = {x: 1, y: 6, z: 3}
    const value = {transform: {position}}
    syncChangedComponents({value}, object, {position: {x: 5, y: 6}})
    // z didn't change in the drag, so it is left alone
    expect(object.position.toArray()).toEqual([1, 6, 7])
  })
})
