import {
  Matrix4,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import type {Camera} from 'three'
import {renderWithCamera} from './renderWithCamera'

function makeOrbit() {
  const orbit = new PerspectiveCamera(33, 2, 0.5, 500)
  orbit.position.set(3, 4, 5)
  orbit.lookAt(0, 1, 0)
  orbit.layers.set(31)
  orbit.updateProjectionMatrix()
  orbit.updateMatrixWorld(true)
  return orbit
}

function state(camera: PerspectiveCamera | OrthographicCamera) {
  const c = camera as PerspectiveCamera
  return {
    matrix: camera.matrix.toArray(),
    matrixWorld: camera.matrixWorld.toArray(),
    matrixWorldInverse: camera.matrixWorldInverse.toArray(),
    projectionMatrix: camera.projectionMatrix.toArray(),
    projectionMatrixInverse: camera.projectionMatrixInverse.toArray(),
    position: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
    rotation: [camera.rotation.x, camera.rotation.y, camera.rotation.z],
    order: camera.rotation.order,
    scale: camera.scale.toArray(),
    up: camera.up.toArray(),
    auto: [
      camera.matrixAutoUpdate,
      camera.matrixWorldAutoUpdate,
      camera.matrixWorldNeedsUpdate,
    ],
    mask: camera.layers.mask,
    near: camera.near,
    far: camera.far,
    zoom: camera.zoom,
    fov: c.fov,
    aspect: c.aspect,
    view: c.view,
  }
}

describe('renderWithCamera', () => {
  it('just calls back with the scene camera when there is no orbit camera', () => {
    const scene = new PerspectiveCamera()
    const before = state(scene)
    const result = renderWithCamera(scene, null, (camera) => {
      expect(camera).toBe(scene)
      return 42
    })
    expect(result).toBe(42)
    expect(state(scene)).toEqual(before)
  })

  it('makes the scene camera look like the orbit camera, then restores it', () => {
    const scene = new PerspectiveCamera(60, 1.5, 0.1, 100)
    scene.position.set(-2, 1, 7)
    scene.rotation.set(0.2, 0.4, 0.1)
    scene.layers.enable(3)
    scene.updateMatrixWorld(true)
    const orbit = makeOrbit()
    const before = state(scene)

    renderWithCamera(scene, orbit, (camera) => {
      expect(camera).toBe(scene)
      expect(scene.matrixWorld.toArray()).toEqual(orbit.matrixWorld.toArray())
      expect(scene.matrixWorldInverse.toArray()).toEqual(
        orbit.matrixWorldInverse.toArray(),
      )
      expect(scene.projectionMatrix.toArray()).toEqual(
        orbit.projectionMatrix.toArray(),
      )
      expect(scene.projectionMatrixInverse.toArray()).toEqual(
        orbit.projectionMatrixInverse.toArray(),
      )
      expect(scene.position.toArray()).toEqual(orbit.position.toArray())
      expect(scene.quaternion.angleTo(orbit.quaternion)).toBeCloseTo(0, 6)
      expect(scene.fov).toBe(33)
      expect(scene.aspect).toBe(2)
      expect(scene.near).toBe(0.5)
      expect(scene.far).toBe(500)
      expect(scene.layers.mask).toBe(orbit.layers.mask)
      expect(scene.matrixAutoUpdate).toBe(false)
      expect(scene.matrixWorldAutoUpdate).toBe(false)
      // A render's own updateMatrixWorld must not undo the swap.
      scene.updateMatrixWorld(true)
      expect(scene.matrixWorld.toArray()).toEqual(orbit.matrixWorld.toArray())
    })

    expect(state(scene)).toEqual(before)
  })

  it('restores euler angles past PI verbatim, not just the quaternion', () => {
    const scene = new PerspectiveCamera()
    scene.rotation.set(4, -3.5, 7, 'ZYX')
    const quaternion = scene.quaternion.clone()
    renderWithCamera(scene, makeOrbit(), () => {})
    expect(scene.rotation.x).toBe(4)
    expect(scene.rotation.y).toBe(-3.5)
    expect(scene.rotation.z).toBe(7)
    expect(scene.rotation.order).toBe('ZYX')
    expect(scene.quaternion.toArray()).toEqual(quaternion.toArray())
    // The link between the two still works afterwards.
    scene.rotation.x = 1
    expect(scene.quaternion.toArray()).not.toEqual(quaternion.toArray())
  })

  it('poses a parented camera so parent * local = the orbit pose', () => {
    const parent = new Object3D()
    parent.position.set(10, -5, 2)
    parent.rotation.set(0.3, 1.1, -0.4)
    parent.scale.setScalar(2)
    const scene = new PerspectiveCamera()
    scene.position.set(1, 2, 3)
    parent.add(scene)
    parent.updateMatrixWorld(true)
    const orbit = makeOrbit()
    const before = state(scene)
    const parentWorld = parent.matrixWorld.toArray()

    renderWithCamera(scene, orbit, () => {
      const composed = new Matrix4()
        .copy(parent.matrixWorld)
        .multiply(scene.matrix)
      composed.elements.forEach((value, index) =>
        expect(value).toBeCloseTo(orbit.matrixWorld.elements[index], 6),
      )
      const position = new Vector3()
      const quaternion = new Quaternion()
      const scale = new Vector3()
      new Matrix4().copy(scene.matrix).decompose(position, quaternion, scale)
      expect(scene.position.distanceTo(position)).toBeCloseTo(0, 6)
      expect(scene.quaternion.angleTo(quaternion)).toBeCloseTo(0, 6)
      // Updating the whole tree keeps the swapped world matrix.
      parent.updateMatrixWorld(true)
      expect(scene.matrixWorld.toArray()).toEqual(orbit.matrixWorld.toArray())
    })

    expect(state(scene)).toEqual(before)
    expect(parent.matrixWorld.toArray()).toEqual(parentWorld)
  })

  it('swaps an orthographic scene camera and keeps its own frustum', () => {
    const scene = new OrthographicCamera(-4, 4, 3, -3, 0.2, 80)
    scene.zoom = 2
    scene.position.set(0, 0, 10)
    scene.updateProjectionMatrix()
    scene.updateMatrixWorld(true)
    const orbit = makeOrbit()
    const before = state(scene)

    renderWithCamera(scene, orbit, () => {
      expect(scene.projectionMatrix.toArray()).toEqual(
        orbit.projectionMatrix.toArray(),
      )
      expect(scene.matrixWorld.toArray()).toEqual(orbit.matrixWorld.toArray())
      expect(scene.near).toBe(0.5)
      expect(scene.far).toBe(500)
      expect(scene.zoom).toBe(2)
    })

    expect(state(scene)).toEqual(before)
    expect([scene.left, scene.right, scene.top, scene.bottom]).toEqual([
      -4, 4, 3, -3,
    ])
  })

  it('restores a camera with user-managed matrices and a view offset', () => {
    const scene = new PerspectiveCamera(50, 1, 1, 10)
    scene.setViewOffset(100, 100, 10, 10, 50, 50)
    scene.matrixAutoUpdate = false
    scene.matrixWorldAutoUpdate = false
    scene.matrix.makeTranslation(1, 2, 3)
    scene.matrixWorld.makeTranslation(1, 2, 3)
    scene.matrixWorldNeedsUpdate = true
    scene.up.set(0, 0, 1)
    scene.scale.set(1, 2, 3)
    const before = state(scene)
    renderWithCamera(scene, makeOrbit(), () => {
      expect(scene.view).toBeNull()
    })
    expect(state(scene)).toEqual(before)
    expect(scene.view?.enabled).toBe(true)
  })

  it('restores when the callback throws and lets the error through', () => {
    const scene = new PerspectiveCamera()
    scene.position.set(5, 5, 5)
    const before = state(scene)
    expect(() =>
      renderWithCamera(scene, makeOrbit(), () => {
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(state(scene)).toEqual(before)
    // And a later call still swaps (the guard was released).
    renderWithCamera(scene, makeOrbit(), () => {
      expect(scene.fov).toBe(33)
    })
  })

  it('runs nested calls as they are, restoring only once', () => {
    const scene = new PerspectiveCamera()
    scene.position.set(1, 1, 1)
    const before = state(scene)
    const orbit = makeOrbit()
    renderWithCamera(scene, orbit, () => {
      const inner = renderWithCamera(scene, orbit, (camera: Camera) => {
        expect(scene.fov).toBe(33)
        return camera
      })
      expect(inner).toBe(scene)
      // Still swapped after the inner call returned.
      expect(scene.fov).toBe(33)
    })
    expect(state(scene)).toEqual(before)
  })

  it('restores right away for a promise and warns', async () => {
    const scene = new PerspectiveCamera()
    const before = state(scene)
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const promise = renderWithCamera(scene, makeOrbit(), async () => 'x')
    expect(state(scene)).toEqual(before)
    expect(warn).toHaveBeenCalledTimes(1)
    await expect(promise).resolves.toBe('x')
    warn.mockRestore()
  })

  it('does not disturb the orbit camera', () => {
    const scene = new PerspectiveCamera()
    const orbit = makeOrbit()
    const before = state(orbit)
    renderWithCamera(scene, orbit, () => {})
    expect(state(orbit)).toEqual(before)
  })
})
