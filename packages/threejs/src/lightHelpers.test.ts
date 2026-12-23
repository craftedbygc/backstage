// Examples are untransformed ESM; the rect-area helper isn't under test.
jest.mock('three/examples/jsm/helpers/RectAreaLightHelper.js', () => ({
  RectAreaLightHelper: class {},
}))

import type {CameraHelper} from 'three'
import {
  AmbientLight,
  DirectionalLight,
  PointLight,
  Scene,
  SpotLight,
} from 'three'
import {isHelperObject} from './debugObjects'
import type {LightHelperManager as LightHelperManagerType} from './lightHelpers'

// After the mock: esbuild moves imports above it.
const {LightHelperManager} = require('./lightHelpers') as {
  LightHelperManager: new () => LightHelperManagerType
}

function shadowHelpers(scene: Scene) {
  return scene.children.filter(
    (child): child is CameraHelper => child.type === 'CameraHelper',
  )
}

describe('LightHelperManager shadow frustums', () => {
  function build() {
    const scene = new Scene()
    const sun = new DirectionalLight()
    sun.castShadow = true
    const spot = new SpotLight()
    spot.castShadow = true
    spot.position.set(2, 5, 1)
    const point = new PointLight()
    point.castShadow = true
    const plain = new DirectionalLight()
    scene.add(
      sun,
      sun.target,
      spot,
      spot.target,
      point,
      plain,
      new AmbientLight(),
    )
    const manager: LightHelperManagerType = new LightHelperManager()
    manager.rebuild(scene, 10)
    return {scene, sun, spot, manager}
  }

  it('adds a camera helper per shadow-casting directional and spot light', () => {
    const {scene, sun, spot, manager} = build()
    const helpers = shadowHelpers(scene)
    expect(helpers).toHaveLength(2)
    expect(helpers.map((h) => h.camera)).toEqual([
      sun.shadow.camera,
      spot.shadow.camera,
    ])
    for (const helper of helpers) expect(isHelperObject(helper)).toBe(true)
    expect(manager.getHelpers()).toEqual(expect.arrayContaining(helpers))
  })

  it('places the frustum on update', () => {
    const {scene, spot, manager} = build()
    manager.update()
    const helper = shadowHelpers(scene)[1]
    expect(helper.camera.matrixWorld.elements[12]).toBeCloseTo(2)
    expect(helper.camera).toBe(spot.shadow.camera)
  })

  it('removes and disposes them on clear and rebuild', () => {
    const {scene, manager} = build()
    const helpers = shadowHelpers(scene)
    const disposed = helpers.map((h) => jest.spyOn(h, 'dispose'))
    manager.clear()
    expect(shadowHelpers(scene)).toHaveLength(0)
    disposed.forEach((spy) => expect(spy).toHaveBeenCalled())
    manager.rebuild(scene, 10)
    expect(shadowHelpers(scene)).toHaveLength(2)
    manager.rebuild(scene, 10)
    expect(shadowHelpers(scene)).toHaveLength(2)
  })
})
