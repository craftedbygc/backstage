import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three'
import type {Material} from 'three'
import {
  DEFAULT_SNAP_STEPS,
  ISOLATE_LAYER,
  computeFramePose,
  computeSnap,
  resolveSnapSteps,
  createIsolation,
  createViewModeManager,
  getWorldBounds,
} from './viewportTools'
import {markDevtoolsObject} from './debugObjects'

describe('computeFramePose', () => {
  const base = {
    center: new Vector3(0, 0, 0),
    position: new Vector3(0, 0, 10),
    target: new Vector3(0, 0, 0),
    fov: 60,
    aspect: 1,
    near: 0.1,
    far: 1000,
  }

  it('fits the sphere along the current view direction with a margin', () => {
    const pose = computeFramePose({...base, radius: 2})
    const expected = (2 / Math.sin(Math.PI / 6)) * 1.2
    expect(pose.position.x).toBeCloseTo(0)
    expect(pose.position.z).toBeCloseTo(expected)
    expect(pose.target.toArray()).toEqual([0, 0, 0])
  })

  it('uses the smaller (horizontal) fov for tall viewports', () => {
    const wide = computeFramePose({...base, radius: 2, aspect: 2})
    const tall = computeFramePose({...base, radius: 2, aspect: 0.5})
    expect(tall.position.z).toBeGreaterThan(wide.position.z)
  })

  it('uses a tenth of the distance (min 1) without bounds', () => {
    expect(computeFramePose({...base, radius: 0}).position.z).toBeCloseTo(1)
    const far = computeFramePose({
      ...base,
      radius: 0,
      position: new Vector3(0, 0, 100),
    })
    expect(far.position.z).toBeCloseTo(10)
  })

  it('shrinks near and grows far only when needed', () => {
    const big = computeFramePose({...base, radius: 5000, far: 100})
    expect(big.far).toBeGreaterThan(100)
    const small = computeFramePose({...base, radius: 0.001, near: 5})
    expect(small.near).toBeLessThan(5)
    const calm = computeFramePose({...base, radius: 2})
    expect(calm.near).toBe(0.1)
    expect(calm.far).toBe(1000)
  })
})

describe('getWorldBounds', () => {
  it('ignores devtools helpers under the object', () => {
    const group = new Group()
    const mesh = new Mesh(new BoxGeometry(2, 2, 2))
    const helper = markDevtoolsObject(new Mesh(new BoxGeometry(100, 100, 100)))
    group.add(mesh, helper)
    group.position.set(5, 0, 0)
    const box = getWorldBounds(group)
    expect(box.min.x).toBeCloseTo(4)
    expect(box.max.x).toBeCloseTo(6)
  })

  it('is empty for objects without geometry', () => {
    expect(getWorldBounds(new Group()).isEmpty()).toBe(true)
  })
})

describe('createIsolation', () => {
  const setup = () => {
    const scene = new Scene()
    const target = new Group()
    const child = new Mesh(new BoxGeometry())
    target.add(child)
    const other = new Mesh(new BoxGeometry())
    const light = new AmbientLight()
    const extra = new Group()
    // An object the app already put on layer 31 must stay there.
    const preExisting = new Mesh(new BoxGeometry())
    preExisting.layers.enable(ISOLATE_LAYER)
    scene.add(target, other, light, extra, preExisting)
    const sceneCamera = new PerspectiveCamera()
    sceneCamera.layers.mask = 0b110
    const orbit = new PerspectiveCamera()
    orbit.layers.mask = sceneCamera.layers.mask
    const isolation = createIsolation({
      getOrbitCamera: () => orbit,
      getSceneCamera: () => sceneCamera,
      getExtras: () => [extra],
    })
    return {
      scene,
      target,
      child,
      other,
      light,
      extra,
      preExisting,
      sceneCamera,
      orbit,
      isolation,
    }
  }

  it('shows only the subtree, lights and extras on layer 31 without touching visible', () => {
    const {scene, target, child, other, light, extra, orbit, isolation} =
      setup()
    isolation.isolate(target, scene)
    expect(isolation.isActive()).toBe(true)
    expect(orbit.layers.mask).toBe((1 << ISOLATE_LAYER) >>> 0)
    for (const o of [target, child, light, extra]) {
      expect(o.layers.isEnabled(ISOLATE_LAYER)).toBe(true)
    }
    expect(other.layers.isEnabled(ISOLATE_LAYER)).toBe(false)
    for (const o of [target, child, other]) expect(o.visible).toBe(true)
  })

  it('picks up extras added later on refresh', () => {
    const {scene, target, isolation} = setup()
    isolation.isolate(target, scene)
    const late = new Group()
    const extras = [late]
    const second = createIsolation({
      getOrbitCamera: () => new PerspectiveCamera(),
      getSceneCamera: () => new PerspectiveCamera(),
      getExtras: () => extras,
    })
    second.isolate(target, scene)
    second.refresh()
    expect(late.layers.isEnabled(ISOLATE_LAYER)).toBe(true)
  })

  it('restores exactly what it changed and the scene camera mask on exit', () => {
    const {
      scene,
      target,
      child,
      light,
      extra,
      preExisting,
      sceneCamera,
      orbit,
      isolation,
    } = setup()
    isolation.isolate(target, scene)
    isolation.clear()
    expect(isolation.isActive()).toBe(false)
    for (const o of [target, child, light, extra]) {
      expect(o.layers.isEnabled(ISOLATE_LAYER)).toBe(false)
    }
    expect(preExisting.layers.isEnabled(ISOLATE_LAYER)).toBe(true)
    expect(orbit.layers.mask).toBe(sceneCamera.layers.mask)
  })
})

describe('createViewModeManager', () => {
  it("overrides the scene material and restores the app's own", () => {
    const scene = new Scene()
    const own = new MeshBasicMaterial()
    scene.overrideMaterial = own
    const manager = createViewModeManager()

    manager.setMode('clay')
    manager.sync(scene)
    expect(scene.overrideMaterial).toBeInstanceOf(MeshStandardMaterial)

    manager.setMode('wireframe')
    manager.sync(scene)
    expect((scene.overrideMaterial as MeshBasicMaterial).wireframe).toBe(true)

    manager.sync(null)
    expect(scene.overrideMaterial).toBe(own)
    manager.dispose()
  })

  it('leaves lines alone while a mode is on', () => {
    const scene = new Scene()
    const material = new LineBasicMaterial()
    scene.add(new Line(new BufferGeometry(), material))
    const manager = createViewModeManager()
    manager.setMode('clay')
    manager.sync(scene)
    expect(material.allowOverride).toBe(false)
    manager.sync(null)
    expect(material.allowOverride).toBe(true)
    manager.dispose()
  })

  it('gives objects with different position nodes shaders of their own', () => {
    const scene = new Scene()
    const manager = createViewModeManager()
    for (const mode of ['wireframe', 'normals', 'clay'] as const) {
      manager.setMode(mode)
      manager.sync(scene)
      const material = scene.overrideMaterial as Material & {
        positionNode?: unknown
      }
      const keyWith = (key?: number) => {
        material.positionNode =
          key === undefined ? null : {isNode: true, getCacheKey: () => key}
        return material.customProgramCacheKey()
      }
      expect(keyWith(1)).toBe(keyWith(1))
      expect(new Set([keyWith(), keyWith(1), keyWith(2)]).size).toBe(3)
    }
    manager.dispose()
  })

  it('restores the previous scene when the active scene changes', () => {
    const a = new Scene()
    const b = new Scene()
    const manager = createViewModeManager()
    manager.setMode('normals')
    manager.sync(a)
    manager.sync(b)
    expect(a.overrideMaterial).toBeNull()
    expect(b.overrideMaterial).not.toBeNull()
    manager.setMode('shaded')
    manager.sync(b)
    expect(b.overrideMaterial).toBeNull()
    manager.dispose()
  })
})

describe('suspending the view mode', () => {
  it("shows the app's own material until it is resumed", () => {
    const scene = new Scene()
    const own = new MeshBasicMaterial()
    scene.overrideMaterial = own
    const manager = createViewModeManager()
    expect(manager.suspend()).not.toThrow()

    manager.setMode('clay')
    manager.sync(scene)
    const clay = scene.overrideMaterial
    const resume = manager.suspend()
    expect(scene.overrideMaterial).toBe(own)
    resume()
    expect(scene.overrideMaterial).toBe(clay)
    manager.dispose()
    expect(scene.overrideMaterial).toBe(own)
  })
})

describe('gizmo snapping', () => {
  it('defaults and sanitises steps', () => {
    expect(resolveSnapSteps()).toEqual({translate: 0.5, rotate: 15, scale: 0.1})
    expect(resolveSnapSteps({translate: 2})).toEqual({
      translate: 2,
      rotate: 15,
      scale: 0.1,
    })
    expect(
      resolveSnapSteps({translate: 0, rotate: -5, scale: Number.NaN}),
    ).toEqual(DEFAULT_SNAP_STEPS)
  })

  it('snaps when on, off when off, and Shift inverts either', () => {
    const steps = resolveSnapSteps({rotate: 90})
    expect(computeSnap(steps, true, false)).toEqual({
      translation: 0.5,
      rotation: Math.PI / 2,
      scale: 0.1,
    })
    const off = {translation: null, rotation: null, scale: null}
    expect(computeSnap(steps, false, false)).toEqual(off)
    expect(computeSnap(steps, true, true)).toEqual(off)
    expect(computeSnap(steps, false, true).translation).toBe(0.5)
  })
})
