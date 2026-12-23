/*
 * @jest-environment jsdom
 */
import {
  BoxGeometry,
  BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
} from 'three'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {createChangeTracker} from './changedValues'
import {autoAddObject, configureBackstageThreejs} from './index'

async function setup() {
  const {sheet, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  return {sheet: sheet.publicApi, ticker}
}

describe('createChangeTracker', () => {
  it('returns everything first, then only what is new', () => {
    const pick = createChangeTracker()
    const first = {a: 1, v: {x: 0, y: 0}, c: {r: 0, g: 0, b: 0, a: 1}}
    expect(pick(first)).toBe(first)
    expect(pick({...first})).toBeUndefined()
    expect(pick({...first, v: {x: 0, y: 2}})).toEqual({v: {y: 2}})
    expect(
      pick({...first, v: {x: 0, y: 2}, c: {r: 1, g: 0, b: 0, a: 1}}),
    ).toEqual({c: {r: 1, g: 0, b: 0, a: 1}})
  })

  it('returns everything again for another target', () => {
    const pick = createChangeTracker()
    const values = {a: 1}
    pick(values, {})
    expect(pick(values, {})).toBe(values)
  })
})

describe('values the app drives', () => {
  it('are left alone when another prop changes', async () => {
    const {sheet, ticker} = await setup()
    const material = new ShaderMaterial({
      uniforms: {uTime: {value: 0}, uSpeed: {value: 1}},
    })
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.name = 'Hero'
    const object = autoAddObject(mesh, sheet)
    ticker.tick()

    material.uniforms.uTime.value = 12
    mesh.position.y = 3
    object.initialValue = {
      material: {uniforms: {uSpeed: 2}},
      transform: {position: {x: 1}},
    } as never
    ticker.tick()

    expect(material.uniforms.uSpeed.value).toBe(2)
    expect(material.uniforms.uTime.value).toBe(12)
    expect(mesh.position.toArray()).toEqual([1, 3, 0])
  })

  it('all go to a material the app swaps in', async () => {
    const {sheet, ticker} = await setup()
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'Hero'
    const object = autoAddObject(mesh, sheet)
    object.initialValue = {material: {roughness: 0.2}} as never
    ticker.tick()

    const next = new MeshStandardMaterial()
    mesh.material = next
    object.initialValue = {
      material: {roughness: 0.2, metalness: 0.7},
    } as never
    ticker.tick()
    expect(next.roughness).toBe(0.2)
    expect(next.metalness).toBe(0.7)
  })
})

describe('morph targets', () => {
  it('get a number each, by name', async () => {
    const {sheet, ticker} = await setup()
    const geometry = new BoxGeometry()
    const smile = new BufferAttribute(new Float32Array(72), 3)
    smile.name = 'mouth.smile'
    geometry.morphAttributes.position = [smile]
    const mesh = new Mesh(geometry, new MeshStandardMaterial())
    mesh.name = 'Face'
    const object = autoAddObject(mesh, sheet)
    ticker.tick()
    expect(object.value).toMatchObject({morphs: {mouth_smile: 0}})

    object.initialValue = {morphs: {mouth_smile: 0.6}} as never
    ticker.tick()
    expect(mesh.morphTargetInfluences).toEqual([0.6])
  })
})

describe("materials: 'separate'", () => {
  let config: {reset(): void}
  beforeEach(() => {
    config = configureBackstageThreejs({materials: 'separate'})
  })
  afterEach(() => config.reset())

  const keys = (sheet: {getObjects(): any[]}) =>
    sheet.getObjects().map((object) => object.address.objectKey)

  it('gives a named material its own object from the first mesh', async () => {
    const {sheet, ticker} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'Steel'
    const a = new Mesh(new BoxGeometry(), material)
    a.name = 'A'
    const b = new Mesh(new BoxGeometry(), material)
    b.name = 'B'

    const objectA = autoAddObject(a, sheet)
    expect(keys(sheet)).toEqual(
      expect.arrayContaining(['A', 'Shared Materials / Steel']),
    )
    expect(objectA.value).not.toHaveProperty('material')
    expect(objectA.getShowPropsOf()).toHaveLength(1)

    const objectB = autoAddObject(b, sheet)
    expect(objectB.getShowPropsOf()).toEqual(objectA.getShowPropsOf())
    objectA.getShowPropsOf()[0].initialValue = {
      material: {roughness: 0.3},
    } as never
    ticker.tick()
    expect(material.roughness).toBe(0.3)

    sheet.detachObject('A')
    expect(keys(sheet)).toContain('Shared Materials / Steel')
    sheet.detachObject('B')
    expect(keys(sheet)).not.toContain('Shared Materials / Steel')
  })

  it('keeps an unnamed material on its mesh', async () => {
    const {sheet} = await setup()
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'A'
    expect(autoAddObject(mesh, sheet).value).toHaveProperty('material')
  })
})
