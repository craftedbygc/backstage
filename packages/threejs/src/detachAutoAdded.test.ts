/*
 * @jest-environment jsdom
 */
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhongMaterial,
  PerspectiveCamera,
  Scene,
} from 'three'
import type {ISheetObject} from '@unseenco/backstage'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {
  autoAddCamera,
  autoAddMaterial,
  autoAddObject,
  detachAutoAdded,
} from './index'
import {getMaterialEntry} from './materialRegistry'
import {
  getObject3DForSheetObject,
  getSheetObjectForObject3D,
  isRegisteredObject,
  onObjectRegistryChange,
} from './objectRegistry'

async function setup() {
  const {sheet, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return {sheet: sheet.publicApi, ticker}
}

function keys(sheet: {getObjects(): ISheetObject[]}): string[] {
  return sheet
    .getObjects()
    .map((o) => o.address.objectKey)
    .filter((key) => key !== 'obj')
}

function mesh(name: string, material = new MeshPhongMaterial()) {
  const m = new Mesh(new BoxGeometry(1, 1, 1), material)
  m.name = name
  return m
}

describe('autoAdd teardown', () => {
  test('sheet.detachObject drops the value subscription and registry link', async () => {
    const {sheet, ticker} = await setup()
    const box = mesh('Box')
    const obj = autoAddObject(box, sheet)
    ticker.tick()

    obj.initialValue = {transform: {position: {x: 3}}}
    ticker.tick()
    expect(box.position.x).toBe(3)

    sheet.detachObject('Box')
    expect(keys(sheet)).toEqual([])
    expect(getSheetObjectForObject3D(box)).toBeUndefined()
    expect(getObject3DForSheetObject(obj)).toBeUndefined()
    expect(isRegisteredObject(box)).toBe(false)
    expect(getMaterialEntry(box.material, sheet)).toBeUndefined()

    // The detached instance no longer drives the mesh.
    obj.initialValue = {transform: {position: {x: 7}}}
    ticker.tick()
    expect(box.position.x).toBe(3)
  })

  test('detachAutoAdded(root) removes every auto-added descendant', async () => {
    const {sheet} = await setup()
    const scene = new Scene()
    const group = new Group()
    group.name = 'Group'
    const a = mesh('A')
    const b = mesh('B')
    const camera = new PerspectiveCamera()
    camera.name = 'Cam'
    group.add(a, b)
    scene.add(group)

    autoAddObject(group, sheet)
    autoAddObject(a, sheet)
    autoAddObject(b, sheet)
    autoAddCamera(camera, sheet, {scene})
    expect(keys(sheet).sort()).toEqual(['A', 'B', 'Cam', 'Group'])

    const registryChanges = jest.fn()
    const unsubscribe = onObjectRegistryChange(registryChanges)
    detachAutoAdded(scene)
    // Registry notifications are coalesced into one microtask.
    await Promise.resolve()
    unsubscribe()

    expect(keys(sheet)).toEqual([])
    for (const object of [group, a, b, camera]) {
      expect(getSheetObjectForObject3D(object)).toBeUndefined()
    }
    expect(registryChanges).toHaveBeenCalledTimes(1)
  })

  test('auto-split shared material is detached with its last mesh', async () => {
    const {sheet, ticker} = await setup()
    const material = new MeshPhongMaterial()
    material.name = 'Grass'
    const a = mesh('A', material)
    const b = mesh('B', material)
    autoAddObject(a, sheet)
    autoAddObject(b, sheet)
    const shared = sheet
      .getObjects()
      .find((o) => o.address.objectKey === 'Shared Materials / Grass')!
    expect(shared).toBeTruthy()

    detachAutoAdded(a)
    expect(keys(sheet).sort()).toEqual(['B', 'Shared Materials / Grass'])

    detachAutoAdded(b)
    expect(keys(sheet)).toEqual([])
    expect(getMaterialEntry(material, sheet)).toBeUndefined()

    shared.initialValue = {material: {opacity: 0.25}}
    ticker.tick()
    expect(material.opacity).toBe(1)
  })

  test('explicit autoAddMaterial outlives its meshes and unlinks on detach', async () => {
    const {sheet} = await setup()
    const material = new MeshPhongMaterial()
    material.name = 'Metal'
    const matObj = autoAddMaterial(material, sheet)
    const a = mesh('A', material)
    const b = mesh('B', material)
    const objA = autoAddObject(a, sheet)
    autoAddObject(b, sheet)

    detachAutoAdded(b)
    expect(keys(sheet).sort()).toEqual(['A', 'Metal'])
    expect(objA.getShowPropsOf()).toContain(matObj)

    detachAutoAdded(matObj)
    expect(keys(sheet)).toEqual(['A'])
    expect(objA.getShowPropsOf()).not.toContain(matObj)
    expect(getMaterialEntry(material, sheet)).toBeUndefined()
  })

  test('sheet.unload cleans up, and re-adding restores a working binding', async () => {
    const {sheet, ticker} = await setup()
    const material = new MeshPhongMaterial()
    material.name = 'Shared'
    const a = mesh('A', material)
    const b = mesh('B', material)
    autoAddObject(a, sheet)
    autoAddObject(b, sheet)

    sheet.unload()
    expect(getSheetObjectForObject3D(a)).toBeUndefined()
    expect(getSheetObjectForObject3D(b)).toBeUndefined()
    expect(getMaterialEntry(material, sheet)).toBeUndefined()

    const sheet2 = sheet.project.sheet(sheet.address.sheetId)
    const objA = autoAddObject(a, sheet2)
    expect(getSheetObjectForObject3D(a)).toBe(objA)
    // Material entry was cleared, so the first mesh embeds it again.
    expect(objA.value).toHaveProperty('material')
    objA.initialValue = {transform: {position: {y: 2}}}
    ticker.tick()
    expect(a.position.y).toBe(2)
  })
})
