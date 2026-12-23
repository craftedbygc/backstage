import {
  AdditiveBlending,
  Color,
  DoubleSide,
  FrontSide,
  LineDashedMaterial,
  MeshBasicMaterial,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NormalBlending,
  PointsMaterial,
  ShaderMaterial,
  SpriteMaterial,
} from 'three'
import type {Material} from 'three'
import {buildMaterialProps} from './buildMaterialProps'

/** The props of the `material` compound. */
function materialProps(
  config: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return (config?.material as {props: Record<string, unknown>}).props
}

function numberRange(config: unknown): [number, number] | undefined {
  if (!config || typeof config !== 'object') return undefined
  const range = (config as {range?: [number, number]}).range
  return range
}

describe('buildMaterialProps number ranges', () => {
  it('uses a 0–1 range for unit-interval material scalars', () => {
    const {config} = buildMaterialProps(
      new MeshPhysicalMaterial({
        metalness: 0.4,
        roughness: 0.6,
        opacity: 0.8,
        clearcoat: 0.2,
        transmission: 0.5,
      }),
    )

    const material = materialProps(config)

    expect(numberRange(material.metalness)).toEqual([0, 1])
    expect(numberRange(material.roughness)).toEqual([0, 1])
    expect(numberRange(material.opacity)).toEqual([0, 1])
    expect(numberRange(material.alphaTest)).toEqual([0, 1])
    expect(numberRange(material.aoMapIntensity)).toEqual([0, 1])
    expect(numberRange(material.clearcoat)).toEqual([0, 1])
    expect(numberRange(material.clearcoatRoughness)).toEqual([0, 1])
    expect(numberRange(material.iridescence)).toEqual([0, 1])
    expect(numberRange(material.sheen)).toEqual([0, 1])
    expect(numberRange(material.sheenRoughness)).toEqual([0, 1])
    expect(numberRange(material.specularIntensity)).toEqual([0, 1])
    expect(numberRange(material.transmission)).toEqual([0, 1])
  })

  it('keeps an unbounded range for intensities, IOR, and physical distances', () => {
    const {config} = buildMaterialProps(
      new MeshPhysicalMaterial({
        emissiveIntensity: 1.5,
        envMapIntensity: 2,
        ior: 1.5,
        thickness: 0.4,
      }),
    )

    const material = materialProps(config)

    expect(numberRange(material.emissiveIntensity)).toEqual([0, Infinity])
    expect(numberRange(material.envMapIntensity)).toEqual([0, Infinity])
    expect(numberRange(material.ior)).toEqual([1, 2.333])
    expect(numberRange(material.iridescenceIOR)).toEqual([0, Infinity])
    expect(numberRange(material.thickness)).toEqual([0, Infinity])
    expect(numberRange(material.bumpScale)).toBeUndefined()
    expect(numberRange(material.displacementScale)).toBeUndefined()
    expect(numberRange(material.displacementBias)).toBeUndefined()
  })

  it('applies the same unit-interval ranges on MeshStandardMaterial', () => {
    const {config} = buildMaterialProps(new MeshStandardMaterial())
    const material = materialProps(config)

    expect(numberRange(material.metalness)).toEqual([0, 1])
    expect(numberRange(material.roughness)).toEqual([0, 1])
    expect(numberRange(material.opacity)).toEqual([0, 1])
    expect(numberRange(material.emissiveIntensity)).toEqual([0, Infinity])
  })
})

describe('buildMaterialProps standard options', () => {
  it('honours exclude and include for side, blending, transparent and wireframe', () => {
    const excluded = materialProps(
      buildMaterialProps(new MeshStandardMaterial(), {
        excludeMaterial: ['side', 'blending', 'transparent', 'wireframe'],
      }).config,
    )
    for (const key of ['side', 'blending', 'transparent', 'wireframe']) {
      expect(excluded).not.toHaveProperty(key)
    }
    expect(excluded).toHaveProperty('depthTest')

    const included = materialProps(
      buildMaterialProps(new MeshStandardMaterial(), {
        includeMaterial: ['roughness'],
      }).config,
    )
    expect(Object.keys(included)).toEqual(['roughness'])
  })

  it('rebuilds the program only when a program-affecting value changes', () => {
    const material = new MeshStandardMaterial()
    const {applier} = buildMaterialProps(material)
    const version = () => material.version
    const apply = (values: Record<string, unknown>) =>
      applier!(material, {material: values})

    apply({side: 'front', transparent: false, flatShading: false})
    expect(version()).toBe(0)

    apply({side: 'double'})
    expect(material.side).toBe(DoubleSide)
    expect(version()).toBe(1)

    apply({side: 'double'})
    expect(version()).toBe(1)

    apply({transparent: true, flatShading: true})
    expect(material.transparent).toBe(true)
    expect(material.flatShading).toBe(true)
    expect(version()).toBe(3)

    apply({blending: 'AdditiveBlending', wireframe: true})
    expect(material.blending).toBe(AdditiveBlending)
    expect(material.wireframe).toBe(true)
    expect(version()).toBe(5)

    // Not program-affecting.
    apply({depthWrite: false, opacity: 0.5})
    expect(version()).toBe(5)
  })
})

describe('buildMaterialProps new props', () => {
  it('adds shininess, specular and flat shading for Phong materials', () => {
    const props = materialProps(
      buildMaterialProps(new MeshPhongMaterial({shininess: 50})).config,
    )
    expect(props).toHaveProperty('shininess')
    expect(props).toHaveProperty('specular')
    expect(props).toHaveProperty('reflectivity')
    expect(props).toHaveProperty('refractionRatio')
    expect(props).toHaveProperty('flatShading')
    expect(props).toHaveProperty('fog')
    expect(props).toHaveProperty('toneMapped')
    expect(props).toHaveProperty('dithering')
    expect(props).toHaveProperty('vertexColors')
    expect(props).toHaveProperty('alphaHash')
    expect(props).not.toHaveProperty('scale')
    expect(props).not.toHaveProperty('rotation')
    expect(props).not.toHaveProperty('size')
  })

  it('skips reflectivity on MeshPhysicalMaterial and adds the physical extras', () => {
    const props = materialProps(
      buildMaterialProps(new MeshPhysicalMaterial()).config,
    )
    expect(props).not.toHaveProperty('reflectivity')
    expect(props).toHaveProperty('anisotropy')
    expect(props).toHaveProperty('anisotropyRotation')
    expect(props).toHaveProperty('dispersion')
    expect(props).toHaveProperty('clearcoatNormalScale')
    expect(props).toHaveProperty('iridescenceThicknessRange')
    expect(numberRange(props.anisotropy)).toEqual([0, 1])
    expect(numberRange(props.anisotropyRotation)).toBeUndefined()
  })

  it('applies iridescenceThicknessRange and clearcoatNormalScale in place', () => {
    const material = new MeshPhysicalMaterial()
    const range = material.iridescenceThicknessRange
    const {applier} = buildMaterialProps(material)
    applier!(material, {
      material: {
        iridescenceThicknessRange: {min: 50, max: 700},
        clearcoatNormalScale: {x: 2, y: 3},
      },
    })
    expect(material.iridescenceThicknessRange).toBe(range)
    expect(range).toEqual([50, 700])
    expect(material.clearcoatNormalScale.toArray()).toEqual([2, 3])
  })

  it('adds point, dash and sprite props only on materials that have them', () => {
    expect(
      materialProps(buildMaterialProps(new PointsMaterial()).config),
    ).toHaveProperty('size')
    expect(
      materialProps(buildMaterialProps(new PointsMaterial()).config),
    ).toHaveProperty('sizeAttenuation')

    const dashed = materialProps(
      buildMaterialProps(new LineDashedMaterial()).config,
    )
    expect(dashed).toHaveProperty('dashSize')
    expect(dashed).toHaveProperty('gapSize')
    expect(dashed).toHaveProperty('scale')

    const sprite = materialProps(
      buildMaterialProps(new SpriteMaterial()).config,
    )
    expect(sprite).toHaveProperty('rotation')
    expect(sprite).toHaveProperty('sizeAttenuation')
  })

  it('tracks gradientMap as a texture slot on toon materials', () => {
    const material = new MeshToonMaterial()
    const {config, transientPaths} = buildMaterialProps(material)
    expect(materialProps(config)).toHaveProperty('gradientMap')
    expect(transientPaths).toContain('material.gradientMap')
  })

  it('labels the material compound with its type', () => {
    const {config} = buildMaterialProps(new MeshPhysicalMaterial())
    expect((config!.material as {label?: string}).label).toBe(
      'material · MeshPhysicalMaterial',
    )

    const material = [new MeshBasicMaterial(), new MeshStandardMaterial()]
    material[1].name = 'Skin'
    const multi = buildMaterialProps(material).config!.material as Record<
      string,
      {label?: string}
    >
    expect(multi['0'].label).toBe('0 · MeshBasicMaterial')
    expect(multi['1'].label).toBe('1 · Skin')
  })

  it('works on a duck-typed material without three material classes', () => {
    const fake = {
      isMaterial: true,
      type: 'MeshStandardNodeMaterial',
      side: FrontSide,
      blending: NormalBlending,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      colorWrite: true,
      alphaTest: 0,
      needsUpdate: false,
      color: new Color('#336699'),
      roughness: 0.4,
      dispersion: 0.2,
      flatShading: false,
      version: 0,
    } as unknown as Material
    const {config, applier} = buildMaterialProps(fake)
    const props = materialProps(config)
    expect(props).toHaveProperty('color')
    expect(props).toHaveProperty('dispersion')
    applier!(fake, {material: {roughness: 0.9, flatShading: true}})
    expect((fake as MeshStandardMaterial).roughness).toBe(0.9)
    expect((fake as MeshStandardMaterial).flatShading).toBe(true)
    expect(fake.needsUpdate).toBe(true)
  })
})

describe('buildMaterialProps keeps registered values', () => {
  it('leaves a colour untouched while it is at its default', () => {
    const material = new MeshStandardMaterial()
    material.color.setRGB(1.7, 0.3337, 0.1111)
    const [r, g, b] = material.color.toArray()
    const {config, applier} = buildMaterialProps(material)

    const rgba = (materialProps(config).color as {default: object}).default
    applier!(material, {material: {color: rgba}})
    expect(material.color.toArray()).toEqual([r, g, b])

    applier!(material, {material: {color: {r: 1, g: 0, b: 0, a: 1}}})
    expect(material.color.r).toBeCloseTo(1.7)
    expect(material.color.g).toBe(0)

    applier!(material, {material: {color: rgba}})
    expect(material.color.toArray()).toEqual([r, g, b])
  })

  it('keeps attenuationDistance Infinity while it is at the shown default', () => {
    const material = new MeshPhysicalMaterial()
    expect(material.attenuationDistance).toBe(Infinity)
    const {config, applier} = buildMaterialProps(material)
    const shown = (
      materialProps(config).attenuationDistance as {
        default: number
      }
    ).default
    expect(shown).toBe(1000)

    applier!(material, {material: {attenuationDistance: 1000}})
    expect(material.attenuationDistance).toBe(Infinity)

    applier!(material, {material: {attenuationDistance: 5}})
    expect(material.attenuationDistance).toBe(5)
  })
})

describe('buildMaterialProps shader uniforms', () => {
  it('skips uniforms the renderer owns on a ShaderMaterial', () => {
    const material = new ShaderMaterial({
      uniforms: {
        uTime: {value: 0},
        fogColor: {value: new Color()},
        fogNear: {value: 1},
        ambientLightColor: {value: new Color()},
        directionalLights: {value: 0},
        pointLightShadows: {value: 0},
        toneMappingExposure: {value: 1},
      },
    })
    const {config} = buildMaterialProps(material)
    const uniforms = (materialProps(config).uniforms as {props: object}).props
    expect(Object.keys(uniforms)).toEqual(['uTime'])
  })

  it('still shows an owned name when passed explicitly', () => {
    const material = new ShaderMaterial({uniforms: {uTime: {value: 0}}})
    const {config} = buildMaterialProps(material, {
      uniforms: {fogNear: {value: 3}},
    })
    const uniforms = (materialProps(config).uniforms as {props: object}).props
    expect(Object.keys(uniforms)).toEqual(['uTime', 'fogNear'])
  })
})

describe('buildMaterialProps order', () => {
  it('lists looks first, then textures, then render state', () => {
    const keys: string[] = Object.keys(
      materialProps(buildMaterialProps(new MeshStandardMaterial()).config),
    )
    expect(keys.slice(0, 3)).toEqual(['color', 'emissive', 'emissiveIntensity'])
    expect(keys.indexOf('envMapIntensity')).toBeLessThan(keys.indexOf('map'))
    expect(keys.indexOf('map')).toBeLessThan(keys.indexOf('side'))
  })
})
