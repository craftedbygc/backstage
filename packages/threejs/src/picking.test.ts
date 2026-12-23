import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
} from 'three'
import type {Object3D} from 'three'
import {
  collectAnalyticCandidates,
  collectPickHits,
  hasRenderableGeometry,
  isVisibleInHierarchy,
} from './picking'

const makeCamera = () => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 0, 10)
  camera.updateMatrixWorld(true)
  return camera
}

const box = () => new Mesh(new BoxGeometry(), new MeshBasicMaterial())

function pickAtCentre(
  scene: Scene,
  camera: PerspectiveCamera,
  registered: Object3D[] = [],
) {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(new Vector2(0, 0), camera)
  return collectPickHits({
    raycaster,
    scene,
    camera,
    viewportHeight: 800,
    focusDistance: 10,
    isRegistered: (o) => registered.includes(o),
  })
}

describe('picking', () => {
  it('ignores hidden objects and objects with a hidden ancestor', () => {
    const scene = new Scene()
    const hiddenGroup = new Group()
    hiddenGroup.visible = false
    const nested = box()
    hiddenGroup.add(nested)
    const hiddenMesh = box()
    hiddenMesh.visible = false
    hiddenMesh.position.z = 2
    const shown = box()
    shown.position.z = -2
    scene.add(hiddenGroup, hiddenMesh, shown)

    expect(isVisibleInHierarchy(nested)).toBe(false)
    const hits = pickAtCentre(scene, makeCamera())
    expect([...new Set(hits.map((h) => h.object.uuid))]).toEqual([shown.uuid])
  })

  it('detects renderable geometry in a subtree', () => {
    const empty = new Group()
    empty.add(new Group())
    expect(hasRenderableGeometry(empty)).toBe(false)
    empty.add(box())
    expect(hasRenderableGeometry(empty)).toBe(true)
  })

  it('picks registered cameras, lights and empties analytically, nearest first', () => {
    const scene = new Scene()
    const empty = new Group()
    empty.position.set(0.05, 0, 5) // nearer than the box, ~ at the ray
    const behind = box()
    behind.position.z = -3
    const unregistered = new Group()
    unregistered.position.set(0, 0, 8)
    scene.add(empty, behind, unregistered)

    const camera = makeCamera()
    const hits = pickAtCentre(scene, camera, [empty])
    expect(hits[0].object === empty).toBe(true)
    expect(hits[1].object === behind).toBe(true)
    expect(hits.some((h) => h.object === unregistered)).toBe(false)
  })

  it('misses analytic objects far from the ray and skips the viewing camera', () => {
    const scene = new Scene()
    const far = new Group()
    far.position.set(3, 0, 0)
    scene.add(far)
    const camera = makeCamera()
    scene.add(camera)
    expect(pickAtCentre(scene, camera, [far, camera])).toHaveLength(0)
    const candidates = collectAnalyticCandidates(scene, {
      isRegistered: () => true,
      skip: camera,
    })
    expect(candidates).toHaveLength(1)
    expect(candidates[0] === far).toBe(true)
  })

  it('respects the camera layers when picking', () => {
    const scene = new Scene()
    const mesh = box()
    mesh.layers.set(1)
    scene.add(mesh)
    const camera = makeCamera()
    expect(pickAtCentre(scene, camera)).toHaveLength(0)
    camera.layers.enable(1)
    expect(pickAtCentre(scene, camera).length).toBeGreaterThan(0)
  })
})
