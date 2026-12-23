/*
 * @jest-environment jsdom
 */
import type { Mesh, MeshStandardMaterial} from 'three';
import {Group, PointLight, Scene} from 'three'
import type {ISheetFactory, ISheetObject} from '@unseenco/backstage'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {addObjectFactories, addObjectFactory} from './index'
import {getObject3DForSheetObject} from './objectRegistry'

async function setup() {
  const {sheet} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  } as $IntentionalAny)
  const scene = new Scene()
  const {projectId, sheetId} = sheet.address

  const setList = (keys: string[]) => {
    getStudio().transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById._ensure({
        projectId,
        sheetId,
      }).createdObjects = Object.fromEntries(
        keys.map((key) => [key, {factory: key.split(' / ')[0]}]),
      )
    })
    getCoreTicker().tick()
  }
  return {sheet: sheet.publicApi, scene, setList}
}

const only = (factory: ISheetFactory | undefined): ISheetObject<any> => {
  expect(factory!.objects).toHaveLength(1)
  return factory!.objects[0]
}

let warn: jest.SpyInstance
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

describe('addObjectFactory', () => {
  test('adds each object to the parent, linked, and removes it with its entry', async () => {
    const {sheet, scene, setList} = await setup()
    const onAdd = jest.fn()
    const onRemove = jest.fn()
    const trees = addObjectFactory(scene, sheet, 'Tree', () => new Group(), {
      onAdd,
      onRemove,
    })

    setList(['Tree / Oak'])
    const [oak] = scene.children
    const oakObject = only(trees)
    expect(oak.name).toBe('Tree / Oak')
    expect(getObject3DForSheetObject(oakObject)).toBe(oak)
    expect(onAdd).toHaveBeenCalledWith(oak, oakObject)

    getStudio().transaction(({set}) =>
      set((oakObject.props as $IntentionalAny).transform.position.x, 3),
    )
    getCoreTicker().tick()
    expect(oak.position.x).toBe(3)

    setList([])
    expect(scene.children).toEqual([])
    expect(onRemove).toHaveBeenCalledWith(oak)

    // Undo brings back the same object as a new instance, values included.
    getStudio().undo()
    getCoreTicker().tick()
    expect(scene.children).toHaveLength(1)
    expect(scene.children[0]).not.toBe(oak)
    expect(scene.children[0].position.x).toBe(3)
  })

  test('registering again, as hot reload does, leaves no duplicates', async () => {
    const {sheet, scene, setList} = await setup()
    addObjectFactory(scene, sheet, 'Tree', () => new Group())
    setList(['Tree / Oak'])
    addObjectFactory(scene, sheet, 'Tree', () => new Group())
    expect(scene.children).toHaveLength(1)
  })
})

describe('addObjectFactories', () => {
  test('makes a point, a light and a mesh', async () => {
    const {sheet, scene, setList} = await setup()
    const {Point, Light, Mesh: MeshFactory} = addObjectFactories(scene, sheet)
    setList(['Point / A', 'Light / B', 'Mesh / C'])

    expect(only(Point).value).toEqual({
      transform: {
        position: {x: 0, y: 0, z: 0},
        rotation: {x: 0, y: 0, z: 0},
      },
    })
    expect(only(Light).value.light.intensity).toBe(10)
    expect(only(MeshFactory).value.shape).toBe('Box')
    expect(scene.children.map((o) => o.type)).toEqual([
      'Object3D',
      'PointLight',
      'Mesh',
    ])
    expect(scene.children[1]).toBeInstanceOf(PointLight)
  })

  test("a mesh's shape changes its geometry, and it frees what it made", async () => {
    const {sheet, scene, setList} = await setup()
    const {Mesh: MeshFactory} = addObjectFactories(scene, sheet, {
      include: ['Mesh'],
    })
    expect(sheet.getObjects()).toHaveLength(1) // the test sheet's own
    setList(['Mesh / A', 'Mesh / B'])
    const [a, b] = scene.children as Mesh<any, MeshStandardMaterial>[]
    expect(a.material).not.toBe(b.material)

    const disposed: string[] = []
    const watch = (what: string, target: $IntentionalAny) =>
      target.addEventListener('dispose', () => disposed.push(what))
    watch('box', a.geometry)
    getStudio().transaction(({set}) =>
      set((MeshFactory!.objects[0] as ISheetObject<any>).props.shape, 'Sphere'),
    )
    getCoreTicker().tick()
    expect(a.geometry.type).toBe('SphereGeometry')
    expect(b.geometry.type).toBe('BoxGeometry')
    expect(disposed).toEqual(['box'])

    watch('sphere', a.geometry)
    watch('material', a.material)
    setList(['Mesh / B'])
    expect(disposed).toEqual(['box', 'sphere', 'material'])
  })
})
