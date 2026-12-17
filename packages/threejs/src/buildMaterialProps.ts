import {types} from '@unseenco/backstage'
import type {Asset} from '@unseenco/backstage-shared/utils/assets'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
  AdditiveBlending,
  BackSide,
  Color,
  CustomBlending,
  DoubleSide,
  Euler,
  FrontSide,
  MultiplyBlending,
  NoBlending,
  NormalBlending,
  RawShaderMaterial,
  ShaderMaterial,
  SubtractiveBlending,
  Vector2,
  Vector3,
} from 'three'
import type {Blending, Side, Material} from 'three'
import {applyBackstageRgbaToColor, colorToBackstageRgba} from './colorUtils'
import {
  createTextureSlotApplier,
  isMaterialTextureProp,
  isBackstageImageAsset,
  isTexture,
  MATERIAL_TEXTURE_PROPS,
  textureToDefaultAssetId,
} from './textureUtils'
import type {TextureSlotApplier} from './textureUtils'
import {applyUniforms, buildUniformsConfig} from './uniformProps'
import type {UniformGuiMap, UniformMap} from './uniformProps'

const MATERIAL_NUMBER_PROPS = [
  'alphaTest',
  'aoMapIntensity',
  'attenuationDistance',
  'bumpScale',
  'clearcoat',
  'clearcoatRoughness',
  'displacementBias',
  'displacementScale',
  'emissiveIntensity',
  'envMapIntensity',
  'ior',
  'iridescence',
  'iridescenceIOR',
  'metalness',
  'opacity',
  'roughness',
  'sheen',
  'sheenRoughness',
  'specularIntensity',
  'thickness',
  'transmission',
] as const

/** Scalars Three.js documents as a 0–1 factor (not a physical distance, IOR, or HDR intensity). */
const UNIT_INTERVAL_MATERIAL_PROPS = new Set<string>([
  'alphaTest',
  'aoMapIntensity',
  'anisotropy',
  'clearcoat',
  'clearcoatRoughness',
  'iridescence',
  'metalness',
  'opacity',
  'reflectivity',
  'refractionRatio',
  'roughness',
  'sheen',
  'sheenRoughness',
  'specularIntensity',
  'transmission',
])

const MATERIAL_COLOR_PROPS = [
  'attenuationColor',
  'color',
  'emissive',
  'sheenColor',
  'specularColor',
] as const

const MATERIAL_VECTOR2_PROPS = ['normalScale'] as const

const MATERIAL_VECTOR3_PROPS = ['envMapRotation'] as const

const SIDE_LABELS = {
  front: FrontSide,
  back: BackSide,
  double: DoubleSide,
} as const

const BLENDING_LABELS = {
  NoBlending,
  NormalBlending,
  AdditiveBlending,
  SubtractiveBlending,
  MultiplyBlending,
  CustomBlending,
} as const

type SideLabel = keyof typeof SIDE_LABELS
type BlendingLabel = keyof typeof BLENDING_LABELS

const SIDE_BY_VALUE = new Map<Side, SideLabel>(
  (Object.entries(SIDE_LABELS) as Array<[SideLabel, Side]>).map(
    ([label, value]) => [value, label],
  ),
)

const BLENDING_BY_VALUE = new Map<Blending, BlendingLabel>(
  (Object.entries(BLENDING_LABELS) as Array<[BlendingLabel, Blending]>).map(
    ([label, value]) => [value, label],
  ),
)

export type MaterialValues = Record<string, unknown>

export type MaterialApplier = (
  material: Material | Material[],
  values: MaterialValues,
) => void

export type BuildMaterialPropsOptions = {
  excludeMaterial?: string[]
  excludeUniforms?: string[]
  includeMaterial?: string[]
  includeUniforms?: string[]
  getAssetUrl?: (asset: Asset) => string | undefined
  /**
   * Extra uniforms (TSL `uniform()` nodes or classic `{value}` objects) shown
   * under `material.uniforms`, for node materials that have no `uniforms`
   * object of their own. Merged over a `ShaderMaterial`'s own uniforms. On a
   * multi-material mesh they go on the first material.
   */
  uniforms?: UniformMap
  uniformsGui?: UniformGuiMap
}

type MaterialConfig = Record<string, unknown>

type BuildSingleMaterialResult = {
  config: MaterialConfig
  transientPaths: TransientPropPath[]
}

function shouldTrackProp(
  key: string,
  exclude: string[],
  include: string[],
): boolean {
  if (exclude.includes(key)) return false
  if (include.length > 0 && !include.includes(key)) return false
  return true
}

function getMaterialFilterOptions(options: BuildMaterialPropsOptions = {}) {
  return {
    excludeMaterial: options.excludeMaterial ?? [],
    excludeUniforms: options.excludeUniforms ?? [],
    includeMaterial: options.includeMaterial ?? [],
    includeUniforms: options.includeUniforms ?? [],
    getAssetUrl: options.getAssetUrl,
    uniformsGui: options.uniformsGui,
  }
}

function buildTexturePropConfig(
  material: Material,
  key: string,
  exclude: string[],
  include: string[],
): unknown | undefined {
  if (!shouldTrackProp(key, exclude, include)) return undefined

  const value = (material as unknown as Record<string, unknown>)[key]
  if (!isMaterialTextureProp(material, key, value)) return undefined

  const defaultId =
    value && isTexture(value) ? textureToDefaultAssetId(value) : ''

  return types.image(defaultId, {label: key, persist: false})
}

function buildStandardMaterialOptions(
  material: Material,
  config: MaterialConfig,
): void {
  const sideLabel = SIDE_BY_VALUE.get(material.side) ?? 'front'
  config.side = types.stringLiteral(
    sideLabel,
    {
      front: 'front',
      back: 'back',
      double: 'double',
    },
    {as: 'menu'},
  )

  const blendingLabel =
    BLENDING_BY_VALUE.get(material.blending) ?? 'NormalBlending'
  config.blending = types.stringLiteral(
    blendingLabel,
    {
      NoBlending: 'NoBlending',
      NormalBlending: 'NormalBlending',
      AdditiveBlending: 'AdditiveBlending',
      SubtractiveBlending: 'SubtractiveBlending',
      MultiplyBlending: 'MultiplyBlending',
      CustomBlending: 'CustomBlending',
    },
    {as: 'menu'},
  )

  config.transparent = types.boolean(material.transparent)
  config.depthTest = types.boolean(material.depthTest)
  config.depthWrite = types.boolean(material.depthWrite)
  config.colorWrite = types.boolean(material.colorWrite)
  config.alphaTest = types.number(material.alphaTest, {
    range: [0, 1],
    nudgeMultiplier: 0.01,
  })

  if ('wireframe' in material) {
    config.wireframe = types.boolean(
      Boolean((material as Material & {wireframe?: boolean}).wireframe),
    )
  }
}

function applyStandardMaterialOptions(
  material: Material,
  values: Record<string, unknown>,
): void {
  const sideLabel = values.side as SideLabel | undefined
  if (sideLabel && sideLabel in SIDE_LABELS) {
    material.side = SIDE_LABELS[sideLabel]
  }

  const blendingLabel = values.blending as BlendingLabel | undefined
  if (blendingLabel && blendingLabel in BLENDING_LABELS) {
    material.blending = BLENDING_LABELS[blendingLabel]
  }

  if (typeof values.transparent === 'boolean') {
    material.transparent = values.transparent
  }
  if (typeof values.depthTest === 'boolean') {
    material.depthTest = values.depthTest
  }
  if (typeof values.depthWrite === 'boolean') {
    material.depthWrite = values.depthWrite
  }
  if (typeof values.colorWrite === 'boolean') {
    material.colorWrite = values.colorWrite
  }
  if (typeof values.alphaTest === 'number') {
    material.alphaTest = values.alphaTest
  }

  if ('wireframe' in material && typeof values.wireframe === 'boolean') {
    ;(material as Material & {wireframe?: boolean}).wireframe = values.wireframe
  }
}

function buildMaterialPropConfig(
  material: Material,
  key: string,
  exclude: string[],
  include: string[],
): unknown | undefined {
  if (!shouldTrackProp(key, exclude, include)) return undefined

  const value = (material as unknown as Record<string, unknown>)[key]
  if (value === undefined || value === null) return undefined
  if (isTexture(value)) return undefined

  if (value instanceof Color) {
    return types.rgba(colorToBackstageRgba(value), {label: key})
  }

  if (value instanceof Vector2) {
    return types.compound(
      {
        x: types.number(value.x, {nudgeMultiplier: 0.01}),
        y: types.number(value.y, {nudgeMultiplier: 0.01}),
      },
      {label: key},
    )
  }

  if (value instanceof Vector3 || value instanceof Euler) {
    return types.compound(
      {
        x: types.number(value.x, {nudgeMultiplier: 0.01}),
        y: types.number(value.y, {nudgeMultiplier: 0.01}),
        z: types.number(value.z, {nudgeMultiplier: 0.01}),
      },
      {label: key},
    )
  }

  if (typeof value === 'number') {
    const sanitized = value === Infinity ? 1000 : value
    return types.number(sanitized, {
      label: key,
      range: UNIT_INTERVAL_MATERIAL_PROPS.has(key) ? [0, 1] : [0, Infinity],
      nudgeMultiplier: 0.01,
    })
  }

  if (typeof value === 'boolean') {
    return types.boolean(value, {label: key})
  }

  return undefined
}

function applyMaterialPropValue(
  material: Material,
  key: string,
  value: unknown,
  applyTexture: TextureSlotApplier | undefined,
): void {
  const current = (material as unknown as Record<string, unknown>)[key]

  if (
    isMaterialTextureProp(material, key, current) &&
    (isBackstageImageAsset(value) || value === undefined)
  ) {
    if (!applyTexture) return

    applyTexture(
      material,
      key,
      value ?? {type: 'image', id: undefined},
      () => {
        const slotValue = (material as unknown as Record<string, unknown>)[key]
        return isTexture(slotValue) ? slotValue : null
      },
      (texture) => {
        ;(material as unknown as Record<string, unknown>)[key] = texture
      },
      () => {
        material.needsUpdate = true
      },
    )
    return
  }

  if (current instanceof Color && value && typeof value === 'object') {
    applyBackstageRgbaToColor(
      current,
      value as {r: number; g: number; b: number; a: number},
    )
    return
  }

  if (current instanceof Vector2 && value && typeof value === 'object') {
    current.copy(value as Vector2)
    return
  }

  if (
    (current instanceof Vector3 || current instanceof Euler) &&
    value &&
    typeof value === 'object'
  ) {
    const next = value as {x: number; y: number; z: number}
    if (current instanceof Euler) {
      current.set(next.x, next.y, next.z)
    } else {
      current.copy(next)
    }
    return
  }

  if (typeof current === 'number' && typeof value === 'number') {
    ;(material as unknown as Record<string, unknown>)[key] = value
    return
  }

  if (typeof current === 'boolean' && typeof value === 'boolean') {
    ;(material as unknown as Record<string, unknown>)[key] = value
  }
}

function buildTrackedMaterialProps(
  material: Material,
  exclude: string[],
  include: string[],
  transientPaths: TransientPropPath[],
  materialPathPrefix: string,
): MaterialConfig {
  const config: MaterialConfig = {}

  if (
    !(material instanceof ShaderMaterial) &&
    !(material instanceof RawShaderMaterial)
  ) {
    for (const key of MATERIAL_NUMBER_PROPS) {
      const propConfig = buildMaterialPropConfig(
        material,
        key,
        exclude,
        include,
      )
      if (propConfig !== undefined) {
        config[key] = propConfig
      }
    }

    for (const key of MATERIAL_COLOR_PROPS) {
      const propConfig = buildMaterialPropConfig(
        material,
        key,
        exclude,
        include,
      )
      if (propConfig !== undefined) {
        config[key] = propConfig
      }
    }

    for (const key of MATERIAL_VECTOR2_PROPS) {
      const propConfig = buildMaterialPropConfig(
        material,
        key,
        exclude,
        include,
      )
      if (propConfig !== undefined) {
        config[key] = propConfig
      }
    }

    for (const key of MATERIAL_VECTOR3_PROPS) {
      const propConfig = buildMaterialPropConfig(
        material,
        key,
        exclude,
        include,
      )
      if (propConfig !== undefined) {
        config[key] = propConfig
      }
    }

    for (const key of MATERIAL_TEXTURE_PROPS) {
      const propConfig = buildTexturePropConfig(material, key, exclude, include)
      if (propConfig !== undefined) {
        config[key] = propConfig
        transientPaths.push(`${materialPathPrefix}.${key}`)
      }
    }
  }

  return config
}

function applyTrackedMaterialProps(
  material: Material,
  values: Record<string, unknown>,
  applyTexture: TextureSlotApplier | undefined,
): void {
  for (const key of Object.keys(values)) {
    if (
      key === 'side' ||
      key === 'blending' ||
      key === 'transparent' ||
      key === 'depthTest' ||
      key === 'depthWrite' ||
      key === 'colorWrite' ||
      key === 'alphaTest' ||
      key === 'wireframe' ||
      key === 'uniforms'
    ) {
      continue
    }

    applyMaterialPropValue(material, key, values[key], applyTexture)
  }
}

function getMaterialUniforms(
  material: Material,
  extraUniforms: UniformMap | undefined,
): UniformMap | undefined {
  const own =
    material instanceof ShaderMaterial || material instanceof RawShaderMaterial
      ? (material.uniforms as UniformMap)
      : undefined
  if (!extraUniforms) return own
  return own ? {...own, ...extraUniforms} : extraUniforms
}

function buildSingleMaterialConfig(
  material: Material,
  options: BuildMaterialPropsOptions,
  materialPathPrefix: string,
  extraUniforms: UniformMap | undefined,
): BuildSingleMaterialResult {
  const {
    excludeMaterial,
    excludeUniforms,
    includeMaterial,
    includeUniforms,
    uniformsGui,
  } = getMaterialFilterOptions(options)

  const config: MaterialConfig = {}
  const transientPaths: TransientPropPath[] = []

  buildStandardMaterialOptions(material, config)
  Object.assign(
    config,
    buildTrackedMaterialProps(
      material,
      excludeMaterial,
      includeMaterial,
      transientPaths,
      materialPathPrefix,
    ),
  )

  const uniforms = getMaterialUniforms(material, extraUniforms)
  if (uniforms) {
    const uniformsConfig = buildUniformsConfig(uniforms, {
      exclude: excludeUniforms,
      include: includeUniforms,
      gui: uniformsGui,
      transientPaths,
      pathPrefix: `${materialPathPrefix}.uniforms`,
    })
    if (uniformsConfig) {
      config.uniforms = uniformsConfig
    }
  }

  return {config, transientPaths}
}

function applySingleMaterialValues(
  material: Material,
  values: Record<string, unknown>,
  applyTexture: TextureSlotApplier | undefined,
  extraUniforms: UniformMap | undefined,
): void {
  applyStandardMaterialOptions(material, values)
  applyTrackedMaterialProps(material, values, applyTexture)

  const uniforms = getMaterialUniforms(material, extraUniforms)
  if (uniforms && values.uniforms && typeof values.uniforms === 'object') {
    applyUniforms(
      uniforms,
      values.uniforms as Record<string, unknown>,
      applyTexture,
    )
  }
}

export function buildMaterialProps(
  material: Material | Material[] | undefined,
  options: BuildMaterialPropsOptions = {},
): {
  config: Record<string, unknown> | undefined
  applier: MaterialApplier | undefined
  transientPaths: TransientPropPath[]
} {
  if (!material) {
    return {config: undefined, applier: undefined, transientPaths: []}
  }

  const {getAssetUrl} = getMaterialFilterOptions(options)
  const applyTexture = getAssetUrl
    ? createTextureSlotApplier(getAssetUrl)
    : undefined

  if (Array.isArray(material)) {
    const entries: Record<string, MaterialConfig> = {}
    const transientPaths: TransientPropPath[] = []

    for (let index = 0; index < material.length; index++) {
      const materialPathPrefix = `material.${index}`
      const result = buildSingleMaterialConfig(
        material[index],
        options,
        materialPathPrefix,
        index === 0 ? options.uniforms : undefined,
      )
      entries[String(index)] = result.config
      transientPaths.push(...result.transientPaths)
    }

    return {
      config: {material: entries},
      transientPaths,
      applier: (target, values) => {
        const materials = Array.isArray(target) ? target : [target]
        const materialValues = values.material as
          | Record<string, Record<string, unknown>>
          | undefined
        if (!materialValues) return

        for (let index = 0; index < materials.length; index++) {
          const entryValues = materialValues[String(index)]
          if (entryValues) {
            applySingleMaterialValues(
              materials[index],
              entryValues,
              applyTexture,
              index === 0 ? options.uniforms : undefined,
            )
          }
        }
      },
    }
  }

  const materialPathPrefix = 'material'
  const {config: singleConfig, transientPaths} = buildSingleMaterialConfig(
    material,
    options,
    materialPathPrefix,
    options.uniforms,
  )

  return {
    config: {material: singleConfig},
    transientPaths,
    applier: (target, values) => {
      const materials = Array.isArray(target) ? target[0] : target
      const materialValues = values.material as
        | Record<string, unknown>
        | undefined
      if (!materials || !materialValues) return
      applySingleMaterialValues(
        materials,
        materialValues,
        applyTexture,
        options.uniforms,
      )
    },
  }
}
