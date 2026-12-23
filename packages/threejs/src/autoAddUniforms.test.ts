/*
 * @jest-environment jsdom
 */
import {
  BoxGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import {texture, uniform} from 'three/tsl'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {
  autoAddMaterial,
  autoAddObject,
  autoAddUniforms,
  detachAutoAdded,
} from './index'
import type {UniformMap} from './index'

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

function tslUniforms() {
  return {
    uProgress: uniform(0.25),
    uCount: uniform(3, 'int'),
    uEnabled: uniform(true),
    uTint: uniform(new Color(1, 0, 0)),
    uOffset: uniform(new Vector2(1, 2)),
    uPosition: uniform(new Vector3(1, 2, 3)),
    uRect: uniform(new Vector4(1, 2, 3, 4)),
    uNoise: texture(new Texture()),
  } as unknown as UniformMap
}

describe('autoAddUniforms', () => {
  test('maps TSL uniform nodes to props', async () => {
    const {sheet} = await setup()
    const uniforms = tslUniforms()
    const obj = autoAddUniforms(uniforms, sheet, {
      objectKey: 'Shader',
      gui: {uProgress: {min: 0, max: 1}},
    })

    const value = obj.value as Record<string, any>
    expect(value.uProgress).toBe(0.25)
    expect(value.uCount).toBe(3)
    expect(value.uEnabled).toBe(true)
    expect(value.uTint).toMatchObject({a: 1})
    expect(value.uOffset).toEqual({x: 1, y: 2})
    expect(value.uPosition).toEqual({x: 1, y: 2, z: 3})
    expect(value.uRect).toEqual({x: 1, y: 2, z: 3, w: 4})
    expect(value).toHaveProperty('uNoise')
  })

  test('writes values back into the nodes, in place', async () => {
    const {sheet, ticker} = await setup()
    const uniforms = tslUniforms()
    const tint = uniforms.uTint.value
    const rect = uniforms.uRect.value
    const obj = autoAddUniforms(uniforms, sheet, {objectKey: 'Shader'})
    ticker.tick()

    obj.initialValue = {
      uProgress: 0.75,
      uCount: 4.6,
      uEnabled: false,
      uTint: {r: 0, g: 1, b: 0, a: 1},
      uRect: {x: 5, w: 8},
    } as never
    ticker.tick()

    expect(uniforms.uProgress.value).toBe(0.75)
    expect(uniforms.uCount.value).toBe(5)
    expect(uniforms.uEnabled.value).toBe(false)
    expect(uniforms.uTint.value).toBe(tint)
    expect((tint as Color).g).toBeCloseTo(1)
    expect((tint as Color).r).toBeCloseTo(0)
    expect(uniforms.uRect.value).toBe(rect)
    expect(rect).toMatchObject({x: 5, y: 2, z: 3, w: 8})
  })

  test('honours excludes and works with classic {value} uniforms', async () => {
    const {sheet} = await setup()
    const obj = autoAddUniforms(
      {uTime: {value: 0}, uScale: {value: 2}},
      sheet,
      {exclude: ['uTime']},
    )
    expect(obj.address.objectKey).toBe('Uniforms')
    expect(Object.keys(obj.value)).toEqual(['uScale'])
  })

  test('detach stops updates', async () => {
    const {sheet, ticker} = await setup()
    const uniforms = {uProgress: uniform(0)} as unknown as UniformMap
    const obj = autoAddUniforms(uniforms, sheet)
    ticker.tick()
    detachAutoAdded(obj)
    expect(sheet.getObjects()).not.toContain(obj)

    obj.initialValue = {uProgress: 1} as never
    ticker.tick()
    expect(uniforms.uProgress.value).toBe(0)
  })

  test('throws when nothing is supported', async () => {
    const {sheet} = await setup()
    expect(() => autoAddUniforms({}, sheet)).toThrow(/no supported uniforms/)
  })
})

describe('uniforms option on autoAddObject / autoAddMaterial', () => {
  test('node-material uniforms appear under material.uniforms', async () => {
    const {sheet, ticker} = await setup()
    const uniforms = {
      uProgress: uniform(0.5),
      uTint: uniform(new Color(0, 0, 1)),
    } as unknown as UniformMap
    // Stand-in for a MeshStandardNodeMaterial: no `uniforms` of its own.
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'Hero'
    const obj = autoAddObject(mesh, sheet, {
      uniforms,
      uniformsGui: {uProgress: {min: 0, max: 1}},
    })
    ticker.tick()

    const value = obj.value as Record<string, any>
    expect(value.material.uniforms.uProgress).toBe(0.5)
    expect(value.material).toHaveProperty('roughness')

    obj.initialValue = {material: {uniforms: {uProgress: 0.9}}} as never
    ticker.tick()
    expect(uniforms.uProgress.value).toBe(0.9)
  })

  test('extra uniforms merge with a ShaderMaterial’s own', async () => {
    const {sheet} = await setup()
    const material = new ShaderMaterial({uniforms: {uA: {value: 1}}})
    material.name = 'Fx'
    const obj = autoAddMaterial(material, sheet, {
      uniforms: {uB: uniform(2)} as unknown as UniformMap,
    })
    const value = obj.value as Record<string, any>
    expect(value.material.uniforms).toEqual({uA: 1, uB: 2})
  })
})

describe('autoAddUniforms labels and paths', () => {
  test('labels the object Uniforms and honours flat transient keys', async () => {
    const {sheet} = await setup()
    const obj = autoAddUniforms(
      {uProgress: uniform(0.5), uOther: uniform(1)} as unknown as UniformMap,
      sheet,
      {transient: ['uProgress']},
    )
    const template = privateAPI(obj).template
    expect(template.getTypeLabel()).toBe('Uniforms')
    expect(template.isTransientPropPath(['uProgress'])).toBe(true)
    expect(template.isTransientPropPath(['uOther'])).toBe(false)
  })

  test('clearing an image on a TSL texture node never sets null', async () => {
    const {sheet} = await setup()
    const original = new Texture()
    const node = texture(original)
    const obj = autoAddUniforms({uNoise: node} as unknown as UniformMap, sheet)
    const values: Array<unknown> = []
    obj.onValuesChange(() => values.push(node.value))
    obj.initialValue = {uNoise: {type: 'image', id: undefined}} as never
    expect(node.value).toBe(original)
    expect(values).not.toContain(null)
  })
})
