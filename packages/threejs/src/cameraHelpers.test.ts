import {PerspectiveCamera, Scene} from 'three'
import {CameraHelperManager} from './cameraHelpers'

describe('CameraHelperManager', () => {
  it('keeps its own matrix so it ignores changes to the camera in between', () => {
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    camera.position.set(1, 2, 3)
    const manager = new CameraHelperManager()
    manager.show(scene, [camera])
    manager.update()
    const [helper] = manager.getHelpers()
    expect(helper.matrix).not.toBe(camera.matrixWorld)
    expect(helper.matrix.elements[12]).toBe(1)

    // devtools.render() borrows the camera's matrixWorld for a moment
    camera.matrixWorld.makeTranslation(9, 9, 9)
    expect(helper.matrix.elements[12]).toBe(1)

    camera.position.set(4, 0, 0)
    manager.update()
    expect(helper.matrix.elements[12]).toBe(4)
    manager.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
