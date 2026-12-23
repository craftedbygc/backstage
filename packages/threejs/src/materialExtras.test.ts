/*
 * @jest-environment jsdom
 */
import {
  ClampToEdgeWrapping,
  Color,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
} from 'three'
import {float, Fn, mix, uniform} from 'three/tsl'
import type {PropGroup} from '@unseenco/backstage'
import {buildMaterialProps} from './buildMaterialProps'
import {claimUniforms, findNamedUniforms, releaseUniforms} from './tslUniforms'
import type {UniformMap} from './uniformProps'

type Conf = {
  props: Record<string, Conf>
  default: unknown
  groups?: PropGroup[]
  display?: string
}

const materialConf = (config: unknown) =>
  (config as {material: Conf}).material as Conf

/** Named like a node material: only the shape matters here. */
const withNodes = (nodes: object) =>
  Object.assign(new MeshPhysicalMaterial(), nodes)

describe('colours above 1', () => {
  it('adds an intensity only when the colour starts as HDR', () => {
    const material = new MeshStandardMaterial({color: 0x336699})
    material.emissive.setRGB(4, 2, 0)
    const conf = materialConf(buildMaterialProps(material).config)
    expect(conf.props).not.toHaveProperty('colorHdrIntensity')
    expect(conf.props.emissiveHdrIntensity.default).toBe(4)
    expect(conf.props.emissive.default).toMatchObject({r: 1, b: 0})
  })

  it('writes colour and intensity independently, and restores the original', () => {
    const material = new MeshStandardMaterial()
    material.emissive.setRGB(4, 2, 0)
    const {config, applier} = buildMaterialProps(material)
    const {emissive} = materialConf(config).props

    applier!(material, {material: {emissiveHdrIntensity: 8}})
    expect(material.emissive.toArray()).toEqual([8, 4, 0])

    applier!(material, {material: {emissive: {r: 0, g: 0, b: 1, a: 1}}})
    expect(material.emissive.toArray()).toEqual([0, 0, 8])

    applier!(material, {
      material: {emissive: emissive.default, emissiveHdrIntensity: 4},
    })
    expect(material.emissive.toArray()).toEqual([4, 2, 0])
  })

  it('works for uniforms', () => {
    const glow = {value: new Color(3, 0, 0)}
    const material = new ShaderMaterial({uniforms: {uGlow: glow}})
    const {config, applier} = buildMaterialProps(material)
    expect(
      materialConf(config).props.uniforms.props.uGlowHdrIntensity.default,
    ).toBe(3)
    applier!(material, {material: {uniforms: {uGlowHdrIntensity: 6}}})
    expect(glow.value.r).toBe(6)
  })
})

describe('groups', () => {
  it('puts every prop but uniforms in one group', () => {
    const conf = materialConf(
      buildMaterialProps(new MeshPhysicalMaterial(), {
        uniforms: {uA: {value: 1}},
      }).config,
    )
    const grouped = conf.groups!.flatMap((group) => group.props)
    expect(new Set(grouped).size).toBe(grouped.length)
    expect([...grouped, 'uniforms'].sort()).toEqual(
      Object.keys(conf.props).sort(),
    )
    expect(conf.groups!.map((group) => group.label)).toEqual([
      'Surface',
      'Clearcoat',
      'Sheen',
      'Iridescence',
      'Transmission',
      'Textures',
      'Render state',
    ])
    expect(conf.groups![0].collapsed).toBe(false)
  })

  it('says which props a node replaces', () => {
    const conf = materialConf(
      buildMaterialProps(withNodes({colorNode: float(1)})).config,
    )
    const overridden = conf.groups!.find(
      (group) => group.label === 'Overridden by nodes',
    )
    expect(overridden!.props.sort()).toEqual(['color', 'map'])
  })
})

describe('texture transforms', () => {
  const textured = () => {
    const map = new Texture()
    return {map, material: new MeshBasicMaterial({map})}
  }

  it('is opt-in and only for textures the material has', () => {
    const {material} = textured()
    expect(
      materialConf(buildMaterialProps(material).config).props,
    ).not.toHaveProperty('mapTransform')
    const {props} = materialConf(
      buildMaterialProps(material, {textureTransforms: true}).config,
    )
    expect(props).toHaveProperty('mapTransform')
    expect(props).not.toHaveProperty('alphaMapTransform')
  })

  it('starts tiling a clamped texture once it moves', () => {
    const {map, material} = textured()
    const {applier} = buildMaterialProps(material, {textureTransforms: true})
    applier!(material, {
      material: {mapTransform: {repeat: {x: 1, y: 1}, offset: {x: 0, y: 0}}},
    })
    expect(map.wrapS).toBe(ClampToEdgeWrapping)

    applier!(material, {material: {mapTransform: {offset: {x: 0.5}}}})
    expect(map.offset.toArray()).toEqual([0.5, 0])
    expect(map.repeat.toArray()).toEqual([1, 1])
    expect(map.wrapS).toBe(RepeatWrapping)
  })
})

describe('named TSL uniforms', () => {
  const glow = () => uniform(1).setName('uGlow')

  it('finds them through shared nodes and Fn() arguments', () => {
    const uGlow = glow()
    const uMix = uniform(0.5).setName('uMix')
    const doubled = uGlow.mul(2)
    const curve = Fn(([x]: [any]) => x.mul(x))
    const material = withNodes({
      colorNode: mix(doubled, doubled.add(uniform(3)), curve(uMix)),
    })
    expect(Object.keys(findNamedUniforms(material)).sort()).toEqual([
      'uGlow',
      'uMix',
    ])
  })

  it('leaves out the ones three updates itself', () => {
    const driven = uniform(1)
      .setName('uDriven')
      .onRenderUpdate(() => 1)
    expect(findNamedUniforms(withNodes({colorNode: driven}))).toEqual({})
  })

  it('shows a shared one on the first material, until that lets go', () => {
    const colorNode = glow()
    const uniformsOf = (uniformsOwner: string) =>
      materialConf(
        buildMaterialProps(withNodes({colorNode}), {uniformsOwner}).config,
      ).props.uniforms

    expect(uniformsOf('a')).toBeDefined()
    expect(uniformsOf('a')).toBeDefined()
    expect(uniformsOf('b')).toBeUndefined()
    releaseUniforms('a')
    expect(uniformsOf('b')).toBeDefined()

    claimUniforms({uGlow: colorNode} as unknown as UniformMap, 'global')
    expect(uniformsOf('b')).toBeUndefined()
    releaseUniforms('global')
  })

  it('does not repeat one that was given under another name', () => {
    const colorNode = glow()
    const {config, applier} = buildMaterialProps(withNodes({colorNode}), {
      uniformsOwner: 'given',
      uniforms: {strength: colorNode} as unknown as UniformMap,
    })
    expect(Object.keys(materialConf(config).props.uniforms.props)).toEqual([
      'strength',
    ])
    applier!(new MeshPhysicalMaterial(), {
      material: {uniforms: {strength: 5}},
    })
    expect(colorNode.value).toBe(5)
    releaseUniforms('given')
  })
})
