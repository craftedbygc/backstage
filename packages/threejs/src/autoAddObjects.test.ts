/*
 * @jest-environment jsdom
 */
import {
  AxesHelper,
  Bone,
  BoxGeometry,
  DirectionalLight,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
} from 'three'
import type {ISheetObject} from '@unseenco/backstage'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {autoAddObject, autoAddObjects} from './index'
import {getSheetObjectForObject3D} from './objectRegistry'

async function setup() {
  const {sheet} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return sheet.publicApi
}

const keys = (sheet: {getObjects(): ISheetObject[]}) =>
  sheet
    .getObjects()
    .map((o) => o.address.objectKey)
    .filter((key) => key !== 'obj')
    .sort()

function mesh(name = '') {
  const m = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
  m.name = name
  return m
}

function named<T extends Object3D>(object: T, name: string): T {
  object.name = name
  return object
}

describe('autoAddObjects', () => {
  test('registers a model with hierarchical keys; Car sits beside Car / Body', async () => {
    const sheet = await setup()
    const root = named(new Group(), 'Car')
    const body = named(mesh(), 'Body')
    const wheels = named(new Group(), 'Wheels')
    const wheelA = named(mesh(), 'Wheel')
    const wheelB = named(mesh(), 'Wheel')
    wheels.add(wheelA, wheelB)
    root.add(body, wheels)

    const {objects} = autoAddObjects(root, sheet)

    expect(keys(sheet)).toEqual([
      'Car',
      'Car / Body',
      'Car / Wheels',
      'Car / Wheels / Wheel',
      'Car / Wheels / Wheel 2',
    ])
    expect(objects.size).toBe(5)
    expect(objects.has(root)).toBe(true)
    expect(objects.get(wheelB)?.address.objectKey).toBe(
      'Car / Wheels / Wheel 2',
    )
    expect(objects.get(wheelA)?.address.objectKey).toBe('Car / Wheels / Wheel')
  })

  test('includeRoot true applies a namespace to the root segment', async () => {
    const sheet = await setup()
    const root = named(new Group(), 'Car')
    root.add(named(mesh(), 'Wheel'))
    autoAddObjects(root, sheet, {includeRoot: true, namespace: 'Cars / '})
    expect(keys(sheet)).toEqual(['Cars / Car', 'Cars / Car / Wheel'])
  })

  test('skips a Scene root, helpers, bones, light targets and unnamed groups', async () => {
    const sheet = await setup()
    const scene = new Scene()
    const sun = named(new DirectionalLight(), 'Sun')
    scene.add(sun, sun.target)
    scene.add(named(new GridHelper(), 'Grid'), new AxesHelper())
    scene.add(named(new Bone(), 'Hips'))
    scene.add(new Group())
    scene.add(named(new PerspectiveCamera(), 'Cam'))
    scene.add(mesh())
    scene.add(new Object3D())

    const {objects} = autoAddObjects(scene, sheet)
    expect(keys(sheet)).toEqual(['Cam', 'Mesh', 'Sun'])
    expect(objects.has(scene)).toBe(false)
  })

  test('includeRoot registers an unnamed scene', async () => {
    const sheet = await setup()
    const scene = new Scene()
    scene.add(named(mesh(), 'Floor'))
    const {objects} = autoAddObjects(scene, sheet, {includeRoot: true})
    expect(keys(sheet)).toEqual(['Scene', 'Scene / Floor'])
    expect(objects.has(scene)).toBe(true)
  })

  test('replaces slashes in names and falls back to the type', async () => {
    const sheet = await setup()
    const root = new Group()
    root.add(named(mesh(), 'a/b'), mesh())
    autoAddObjects(root, sheet, {includeRoot: false})
    expect(keys(sheet)).toEqual(['Mesh', 'a-b'])
  })

  test('filter and getOptions control what is registered', async () => {
    const sheet = await setup()
    const root = new Group()
    const a = named(mesh(), 'A')
    const b = named(mesh(), 'B')
    const c = named(mesh(), 'C')
    root.add(a, b, c)
    autoAddObjects(root, sheet, {
      includeRoot: false,
      filter: (object) => object !== a,
      getOptions: (object) =>
        object === b ? false : {objectKey: 'Custom C', trackMaterial: false},
    })
    expect(keys(sheet)).toEqual(['Custom C'])
    expect(
      sheet.getObjects().find((o) => o.address.objectKey === 'Custom C')!.value,
    ).not.toHaveProperty('material')
  })

  test('keeps objects that are registered already and detach only removes new ones', async () => {
    const sheet = await setup()
    const root = new Group()
    const a = named(mesh(), 'A')
    const b = named(mesh(), 'B')
    root.add(a, b)
    const existing = autoAddObject(a, sheet, {objectKey: 'Mine'})

    const {objects, detach} = autoAddObjects(root, sheet, {includeRoot: false})
    expect(objects.get(a)).toBe(existing)
    expect(keys(sheet)).toEqual(['B', 'Mine'])

    detach()
    expect(keys(sheet)).toEqual(['Mine'])
    expect(getSheetObjectForObject3D(a)).toBe(existing)
    expect(getSheetObjectForObject3D(b)).toBeUndefined()
  })
})
