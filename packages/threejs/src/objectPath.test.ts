import {CameraHelper, Group, Mesh, PerspectiveCamera, Scene} from 'three'
import {findObjectByPath, getObjectPath} from './objectPath'

function buildScene() {
  const scene = new Scene()
  const model = new Group()
  model.name = 'Model / a:1'
  const meshes = [new Mesh(), new Mesh()]
  model.add(...meshes)
  scene.add(model)
  return {scene, model, meshes}
}

it('finds the same object in another copy of the scene', () => {
  const here = buildScene()
  const there = buildScene()
  // Loaded in another order, with helpers in between.
  there.scene.children.unshift(new Mesh())
  there.model.children.unshift(new CameraHelper(new PerspectiveCamera()))

  const find = (object: Parameters<typeof getObjectPath>[1]) =>
    findObjectByPath(there.scene, getObjectPath(here.scene, object)!)
  expect(find(here.scene)).toBe(there.scene)
  expect(find(here.model)).toBe(there.model)
  expect(find(here.meshes[1])).toBe(there.meshes[1])
})

it('is null for what is not there', () => {
  const {scene, model, meshes} = buildScene()
  const path = getObjectPath(scene, meshes[1])!
  model.remove(meshes[1])
  expect(findObjectByPath(scene, path)).toBeNull()
  expect(getObjectPath(scene, meshes[1])).toBeNull()
})
