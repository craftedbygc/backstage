import {types} from '@unseenco/backstage'
import type {PropGroup} from '@unseenco/backstage'
import type {Asset} from '@unseenco/backstage-shared/utils/assets'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
  AdditiveBlending,
  BackSide,
  CustomBlending,
  DoubleSide,
  FrontSide,
  MultiplyBlending,
  NoBlending,
  NormalBlending,
  SubtractiveBlending,
} from 'three'
import type {Blending, Side, Material, Texture, Color} from 'three'
import {angle, eulerProps} from './angleProps'
import {assignComponents} from './changedValues'
import {
  applyBackstageRgbaToColor,
  applyHdrIntensity,
  buildColorProps,
  colorKeyOfHdrIntensity,
} from './colorUtils'
import {
  createTextureSlotApplier,
  isMaterialTextureProp,
  isBackstageImageAsset,
  isTexture,
  MATERIAL_TEXTURE_PROPS,
  textureToDefaultAssetId,
} from './textureUtils'
import type {TextureSlotApplier} from './textureUtils'
import {
  applyTextureTransform,
  buildTextureTransformProps,
  slotOfTextureTransform,
} from './textureTransformProps'
import {
  claimUniforms,
  collectMaterialUniforms,
  findOverriddenProps,
} from './tslUniforms'
import {getMaterialTypeLabel} from './objectTypes'
import {
  applyUniforms,
  buildUniformsConfig,
  isRendererOwnedUniform,
} from './uniformProps'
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
  'shininess',
  'reflectivity',
  'refractionRatio',
  'lightMapIntensity',
  'anisotropy',
  'anisotropyRotation',
  'dispersion',
  'size',
  'dashSize',
  'gapSize',
  'scale',
  'rotation',
] as const

/** Signed values (offsets, angles): no lower bound. */
const UNBOUNDED_MATERIAL_PROPS = new Set<string>([
  'bumpScale',
  'displacementBias',
  'displacementScale',
])

/** Radians, shown in degrees. */
const ANGLE_MATERIAL_PROPS = new Set<string>(['anisotropyRotation', 'rotation'])

const MATERIAL_RANGE_OVERRIDES: Record<string, [number, number]> = {
  ior: [1, 2.333],
}

/** Booleans that change the compiled program, so a change needs `needsUpdate`. */
const PROGRAM_BOOLEAN_PROPS = [
  'flatShading',
  'vertexColors',
  'fog',
  'toneMapped',
  'dithering',
  'alphaHash',
  'sizeAttenuation',
] as const

const PROGRAM_AFFECTING_KEYS = new Set<string>([
  ...PROGRAM_BOOLEAN_PROPS,
  'side',
  'transparent',
  'blending',
  'wireframe',
  'premultipliedAlpha',
])

/** Keys written by {@link applyStandardMaterialOptions}. */
const STANDARD_OPTION_KEYS = new Set<string>([
  'side',
  'blending',
  'transparent',
  'depthTest',
  'depthWrite',
  'colorWrite',
  'alphaTest',
  'wireframe',
])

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
  'specular',
] as const

const MATERIAL_VECTOR2_PROPS = ['normalScale', 'clearcoatNormalScale'] as const

const MATERIAL_VECTOR3_PROPS = ['envMapRotation'] as const

const MATERIAL_RANGE_PROPS = ['iridescenceThicknessRange'] as const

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
  /**
   * Names the object the props are for. Named TSL uniforms found in the
   * material's graph are claimed for it; without it none are looked for.
   */
  uniformsOwner?: string
  /** The {@link uniformsOwner} of this material on other sheets. */
  sameMaterialOwners?: readonly string[]
  /** Add the repeat and offset of the textures it has. */
  textureTransforms?: boolean
}

type MaterialConfig = Record<string, unknown>

type BuildSingleMaterialResult = {
  config: MaterialConfig
  groups: PropGroup[]
  /** The uniforms its props drive, besides a `ShaderMaterial`'s own. */
  extraUniforms: UniformMap | undefined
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

type Flagged = Record<string, unknown>

const flag = (value: unknown, name: string): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as Flagged)[name] === true

const isColor = (v: unknown): v is Color => flag(v, 'isColor')
const isVector2 = (v: unknown): v is {x: number; y: number; copy: unknown} =>
  flag(v, 'isVector2')
const isVector3 = (v: unknown): v is {x: number; y: number; z: number} =>
  flag(v, 'isVector3')
const isEuler = (v: unknown): v is {x: number; y: number; z: number} =>
  flag(v, 'isEuler')

const asRecord = (material: Material) =>
  material as unknown as Record<string, unknown>

function isShaderMaterialLike(material: Material): boolean {
  return (
    flag(material, 'isShaderMaterial') || flag(material, 'isRawShaderMaterial')
  )
}

function isNumberPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  )
}

/**
 * Non-finite numbers shown as a finite default (`attenuationDistance: Infinity`
 * is shown as 1000). While the prop still equals that default the original
 * value is kept.
 */
const nonFiniteOriginals = new WeakMap<
  Material,
  Map<string, {shown: number; original: number}>
>()

function rememberNonFinite(
  material: Material,
  key: string,
  shown: number,
  original: number,
) {
  let entries = nonFiniteOriginals.get(material)
  if (!entries) {
    entries = new Map()
    nonFiniteOriginals.set(material, entries)
  }
  entries.set(key, {shown, original})
}

function shouldTrackNumberProp(material: Material, key: string): boolean {
  if (key === 'reflectivity') return !flag(material, 'isMeshPhysicalMaterial')
  if (key === 'scale') return 'dashSize' in material
  if (key === 'rotation') return flag(material, 'isSpriteMaterial')
  return true
}

function numberRangeFor(key: string): [number, number] | undefined {
  if (key in MATERIAL_RANGE_OVERRIDES) return MATERIAL_RANGE_OVERRIDES[key]
  if (UNBOUNDED_MATERIAL_PROPS.has(key)) return undefined
  return UNIT_INTERVAL_MATERIAL_PROPS.has(key) ? [0, 1] : [0, Infinity]
}

function buildTexturePropConfig(
  material: Material,
  key: string,
  exclude: string[],
  include: string[],
): unknown | undefined {
  if (!shouldTrackProp(key, exclude, include)) return undefined

  const value = asRecord(material)[key]
  if (!isMaterialTextureProp(material, key, value)) return undefined

  const defaultId =
    value && isTexture(value) ? textureToDefaultAssetId(value) : ''

  return types.image(defaultId, {label: key, persist: false})
}

function buildStandardMaterialOptions(
  material: Material,
  config: MaterialConfig,
  exclude: string[],
  include: string[],
): void {
  const track = (key: string) => shouldTrackProp(key, exclude, include)

  if (track('side')) {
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
  }

  if (track('blending')) {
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
  }

  if (track('transparent'))
    config.transparent = types.boolean(material.transparent)
  if (track('depthTest')) config.depthTest = types.boolean(material.depthTest)
  if (track('depthWrite'))
    config.depthWrite = types.boolean(material.depthWrite)
  if (track('colorWrite'))
    config.colorWrite = types.boolean(material.colorWrite)
  if (track('alphaTest')) {
    config.alphaTest = types.number(material.alphaTest, {
      range: [0, 1],
      nudgeMultiplier: 0.01,
    })
  }

  if ('wireframe' in material && track('wireframe')) {
    config.wireframe = types.boolean(
      Boolean((material as Material & {wireframe?: boolean}).wireframe),
    )
  }
}

/** Sets a value that changes the compiled program, rebuilding it only on a real change. */
function setProgramValue(material: Material, key: string, next: unknown) {
  const record = asRecord(material)
  if (record[key] === next) return
  record[key] = next
  material.needsUpdate = true
}

function applyStandardMaterialOptions(
  material: Material,
  values: Record<string, unknown>,
): void {
  const sideLabel = values.side as SideLabel | undefined
  if (sideLabel && sideLabel in SIDE_LABELS) {
    setProgramValue(material, 'side', SIDE_LABELS[sideLabel])
  }

  const blendingLabel = values.blending as BlendingLabel | undefined
  if (blendingLabel && blendingLabel in BLENDING_LABELS) {
    setProgramValue(material, 'blending', BLENDING_LABELS[blendingLabel])
  }

  if (typeof values.transparent === 'boolean') {
    setProgramValue(material, 'transparent', values.transparent)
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
    // three's alphaTest setter rebuilds the program itself when it crosses 0.
    material.alphaTest = values.alphaTest
  }

  if ('wireframe' in material && typeof values.wireframe === 'boolean') {
    setProgramValue(material, 'wireframe', values.wireframe)
  }
}

function buildMaterialPropConfig(
  material: Material,
  key: string,
  exclude: string[],
  include: string[],
): unknown | undefined {
  if (!shouldTrackProp(key, exclude, include)) return undefined

  const value = asRecord(material)[key]
  if (value === undefined || value === null) return undefined
  if (isTexture(value)) return undefined

  if (isVector2(value)) {
    return types.compound(
      {
        x: types.number(value.x, {nudgeMultiplier: 0.01}),
        y: types.number(value.y, {nudgeMultiplier: 0.01}),
      },
      {label: key},
    )
  }

  if (isEuler(value)) return types.compound(eulerProps(value), {label: key})

  if (isVector3(value)) {
    return types.compound(
      {
        x: types.number(value.x, {nudgeMultiplier: 0.01}),
        y: types.number(value.y, {nudgeMultiplier: 0.01}),
        z: types.number(value.z, {nudgeMultiplier: 0.01}),
      },
      {label: key},
    )
  }

  if (isNumberPair(value)) {
    return types.compound(
      {
        min: types.number(value[0], {nudgeMultiplier: 1}),
        max: types.number(value[1], {nudgeMultiplier: 1}),
      },
      {label: key},
    )
  }

  if (typeof value === 'number') {
    if (!shouldTrackNumberProp(material, key)) return undefined
    const sanitized = value === Infinity ? 1000 : value
    if (sanitized !== value) rememberNonFinite(material, key, sanitized, value)
    if (ANGLE_MATERIAL_PROPS.has(key)) return angle(sanitized, {label: key})
    const range = numberRangeFor(key)
    return types.number(sanitized, {
      label: key,
      ...(range ? {range} : {}),
      nudgeMultiplier: 0.01,
    })
  }

  if (typeof value === 'boolean') {
    return types.boolean(value, {label: key})
  }

  return undefined
}

function getSiblingTexture(material: Material, key: string): Texture | null {
  for (const other of MATERIAL_TEXTURE_PROPS) {
    if (other === key) continue
    const value = asRecord(material)[other]
    if (isTexture(value)) return value
  }
  return null
}

function applyMaterialPropValue(
  material: Material,
  key: string,
  value: unknown,
  applyTexture: TextureSlotApplier | undefined,
): void {
  const record = asRecord(material)
  const current = record[key]

  const colorKey = colorKeyOfHdrIntensity(key)
  if (colorKey) {
    const color = record[colorKey]
    if (isColor(color) && typeof value === 'number') {
      applyHdrIntensity(color, value)
    }
    return
  }

  const slot = slotOfTextureTransform(key)
  if (slot) {
    if (value && typeof value === 'object') {
      applyTextureTransform(material, slot, value)
    }
    return
  }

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
        const slotValue = record[key]
        return isTexture(slotValue) ? slotValue : null
      },
      (texture) => {
        record[key] = texture
      },
      () => {
        material.needsUpdate = true
      },
      {
        materialKey: key,
        getSibling: () => getSiblingTexture(material, key),
      },
    )
    return
  }

  if (isColor(current) && value && typeof value === 'object') {
    applyBackstageRgbaToColor(
      current,
      value as {r: number; g: number; b: number; a: number},
    )
    return
  }

  if (isVector2(current) && value && typeof value === 'object') {
    assignComponents(current, value)
    return
  }

  if (
    (isVector3(current) || isEuler(current)) &&
    value &&
    typeof value === 'object'
  ) {
    assignComponents(current, value)
    return
  }

  if (isNumberPair(current) && value && typeof value === 'object') {
    const next = value as {min?: unknown; max?: unknown}
    if (typeof next.min === 'number') current[0] = next.min
    if (typeof next.max === 'number') current[1] = next.max
    return
  }

  if (typeof current === 'number' && typeof value === 'number') {
    const kept = nonFiniteOriginals.get(material)?.get(key)
    record[key] = kept && value === kept.shown ? kept.original : value
    return
  }

  if (typeof current === 'boolean' && typeof value === 'boolean') {
    if (PROGRAM_AFFECTING_KEYS.has(key)) {
      setProgramValue(material, key, value)
    } else {
      record[key] = value
    }
  }
}

function buildTrackedMaterialProps(
  material: Material,
  exclude: string[],
  include: string[],
  transientPaths: TransientPropPath[],
  materialPathPrefix: string,
  textureTransforms: boolean,
): MaterialConfig {
  const config: MaterialConfig = {}

  if (!isShaderMaterialLike(material)) {
    const keys = [
      ...MATERIAL_NUMBER_PROPS,
      ...MATERIAL_COLOR_PROPS,
      ...MATERIAL_VECTOR2_PROPS,
      ...MATERIAL_VECTOR3_PROPS,
      ...MATERIAL_RANGE_PROPS,
      ...PROGRAM_BOOLEAN_PROPS,
    ]
    for (const key of keys) {
      const color = asRecord(material)[key]
      if (isColor(color)) {
        if (shouldTrackProp(key, exclude, include)) {
          Object.assign(config, buildColorProps(key, color))
        }
        continue
      }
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

    if (textureTransforms) {
      Object.assign(
        config,
        buildTextureTransformProps(material, (slot) =>
          shouldTrackProp(slot, exclude, include),
        ),
      )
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
    if (STANDARD_OPTION_KEYS.has(key) || key === 'uniforms') continue

    applyMaterialPropValue(material, key, values[key], applyTexture)
  }
}

type UniformsCacheEntry = {
  own: UniformMap | undefined
  extra: UniformMap | undefined
  result: UniformMap | undefined
}

/** Keeps the merged map stable per material: texture slot state is keyed on it. */
const uniformsCache = new WeakMap<Material, UniformsCacheEntry>()

function getMaterialUniforms(
  material: Material,
  extraUniforms: UniformMap | undefined,
): UniformMap | undefined {
  const own = isShaderMaterialLike(material)
    ? (material as unknown as {uniforms: UniformMap}).uniforms
    : undefined

  const cached = uniformsCache.get(material)
  if (cached && cached.own === own && cached.extra === extraUniforms) {
    return cached.result
  }

  let result: UniformMap | undefined
  if (own) {
    const owned: UniformMap = {}
    for (const key in own) {
      if (!isRendererOwnedUniform(key)) owned[key] = own[key]
    }
    result = extraUniforms ? {...owned, ...extraUniforms} : owned
  } else {
    result = extraUniforms
  }

  uniformsCache.set(material, {own, extra: extraUniforms, result})
  return result
}

/** Shown first in the details panel: what people reach for most. */
const LEADING_MATERIAL_KEYS = [
  'uniforms',
  'color',
  'emissive',
  'emissiveIntensity',
  'roughness',
  'metalness',
  'specular',
  'shininess',
  'opacity',
]

const SURFACE = 'Surface'
const RENDER_STATE = 'Render state'
const OVERRIDDEN = 'Overridden by nodes'

/** Headings in the details panel, after {@link SURFACE}, which has the rest. */
const MATERIAL_GROUPS: Array<[label: string, keys: RegExp]> = [
  ['Clearcoat', /^clearcoat(Roughness)?$/],
  ['Sheen', /^sheen(Roughness|Color)?$/],
  ['Iridescence', /^iridescence(IOR|ThicknessRange)?$/],
  ['Transmission', /^(transmission|thickness|dispersion|attenuation\w+)$/],
  [
    'Textures',
    /^(normalScale|clearcoatNormalScale|bumpScale|displacement(Scale|Bias)|(ao|light)MapIntensity|\w+Transform)$/,
  ],
]

const GROUP_LABELS = [
  SURFACE,
  ...MATERIAL_GROUPS.map(([label]) => label),
  RENDER_STATE,
  OVERRIDDEN,
]

function groupOf(key: string): string {
  if ((MATERIAL_TEXTURE_PROPS as readonly string[]).includes(key)) {
    return 'Textures'
  }
  if (STANDARD_OPTION_KEYS.has(key) || PROGRAM_AFFECTING_KEYS.has(key)) {
    return RENDER_STATE
  }
  const propKey = colorKeyOfHdrIntensity(key) ?? key
  return MATERIAL_GROUPS.find(([, keys]) => keys.test(propKey))?.[0] ?? SURFACE
}

/**
 * Collapsible headings for a material's props. Uniforms stay above them. Props
 * that a node replaces go under a heading that says so.
 */
function groupMaterialConfig(
  material: Material,
  config: MaterialConfig,
): PropGroup[] {
  const overridden = findOverriddenProps(material)
  const byLabel = new Map(GROUP_LABELS.map((label) => [label, [] as string[]]))

  for (const key of Object.keys(config)) {
    if (key === 'uniforms') continue
    const propKey =
      colorKeyOfHdrIntensity(key) ?? slotOfTextureTransform(key) ?? key
    const label = overridden.has(propKey) ? OVERRIDDEN : groupOf(key)
    byLabel.get(label)!.push(key)
  }

  return [...byLabel]
    .filter(([, props]) => props.length > 0)
    .map(([label, props]) => ({label, props, collapsed: label !== SURFACE}))
}

/** What people reach for first, then group by group. Only affects display order. */
function orderMaterialConfig(config: MaterialConfig): MaterialConfig {
  const rank = (key: string) => {
    const leading = LEADING_MATERIAL_KEYS.indexOf(
      colorKeyOfHdrIntensity(key) ?? key,
    )
    return leading >= 0
      ? leading
      : LEADING_MATERIAL_KEYS.length + GROUP_LABELS.indexOf(groupOf(key))
  }
  return Object.fromEntries(
    Object.entries(config).sort(([a], [b]) => rank(a) - rank(b)),
  )
}

function materialLabelName(material: Material): string {
  return material.name?.trim() || getMaterialTypeLabel(material)
}

function buildSingleMaterialConfig(
  material: Material,
  options: BuildMaterialPropsOptions,
  materialPathPrefix: string,
  givenUniforms: UniformMap | undefined,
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

  buildStandardMaterialOptions(
    material,
    config,
    excludeMaterial,
    includeMaterial,
  )
  Object.assign(
    config,
    buildTrackedMaterialProps(
      material,
      excludeMaterial,
      includeMaterial,
      transientPaths,
      materialPathPrefix,
      options.textureTransforms === true,
    ),
  )

  const extraUniforms = options.uniformsOwner
    ? collectMaterialUniforms(
        material,
        givenUniforms,
        options.uniformsOwner,
        options.sameMaterialOwners,
      )
    : givenUniforms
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

  const ordered = orderMaterialConfig(config)
  return {
    config: ordered,
    groups: groupMaterialConfig(material, ordered),
    extraUniforms,
    transientPaths,
  }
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

function compound({config, groups}: BuildSingleMaterialResult, label: string) {
  return types.compound(config as Parameters<typeof types.compound>[0], {
    label,
    groups,
  })
}

/**
 * Prop config and applier for a material. The applier takes the values that
 * changed, down to one component of a vector.
 */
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
  const claim = (uniforms: UniformMap | undefined) => {
    if (uniforms && options.uniformsOwner) {
      claimUniforms(uniforms, options.uniformsOwner)
    }
  }

  if (Array.isArray(material)) {
    const entries: Record<string, unknown> = {}
    const transientPaths: TransientPropPath[] = []
    const extraUniforms: Array<UniformMap | undefined> = []

    for (let index = 0; index < material.length; index++) {
      const materialPathPrefix = `material.${index}`
      const result = buildSingleMaterialConfig(
        material[index],
        options,
        materialPathPrefix,
        index === 0 ? options.uniforms : undefined,
      )
      claim(result.extraUniforms)
      extraUniforms.push(result.extraUniforms)
      entries[String(index)] = compound(
        result,
        `${index} · ${materialLabelName(material[index])}`,
      )
      transientPaths.push(...result.transientPaths)
    }

    return {
      config: {material: entries},
      transientPaths,
      applier: (target, values) => {
        const materials = Array.isArray(target) ? target : [target]
        const materialValues = values.material as
          Record<string, Record<string, unknown>> | undefined
        if (!materialValues) return

        for (let index = 0; index < materials.length; index++) {
          const entryValues = materialValues[String(index)]
          if (entryValues) {
            applySingleMaterialValues(
              materials[index],
              entryValues,
              applyTexture,
              extraUniforms[index],
            )
          }
        }
      },
    }
  }

  const materialPathPrefix = 'material'
  const result = buildSingleMaterialConfig(
    material,
    options,
    materialPathPrefix,
    options.uniforms,
  )
  claim(result.extraUniforms)

  return {
    config: {
      material: compound(
        result,
        `material · ${getMaterialTypeLabel(material)}`,
      ),
    },
    transientPaths: result.transientPaths,
    applier: (target, values) => {
      const materials = Array.isArray(target) ? target[0] : target
      const materialValues = values.material as
        Record<string, unknown> | undefined
      if (!materials || !materialValues) return
      applySingleMaterialValues(
        materials,
        materialValues,
        applyTexture,
        result.extraUniforms,
      )
    },
  }
}
