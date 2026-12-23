import {types} from '@unseenco/backstage'
import type {TransientPropPath} from '@unseenco/backstage-shared/utils/transientPropPaths'
import type {Color, Vector2, Vector3, Vector4} from 'three'
import {
  applyBackstageRgbaToColor,
  applyHdrIntensity,
  buildColorProps,
  colorKeyOfHdrIntensity,
} from './colorUtils'
import {numberTypeOptionsFromUniformGui} from './parseUniformGui'
import type {UniformGuiOptions, UniformWithGui} from './parseUniformGui'
import {
  isBackstageImageAsset,
  isTexture,
  isUniformTextureProp,
  isUnsupportedUniformValue,
  textureToDefaultAssetId,
} from './textureUtils'
import type {TextureSlotApplier} from './textureUtils'

/**
 * Anything with a mutable `value`: a classic `ShaderMaterial` uniform
 * (`{value}`), or a TSL `uniform()` / `texture()` node from `three/tsl`.
 * Detected by shape only, so this module never imports `three/tsl` or
 * `three/webgpu`.
 */
export type UniformLike = {
  value: unknown
  gui?: UniformWithGui['gui']
  /** TSL node type (`'float'`, `'int'`, `'vec3'`, …). */
  nodeType?: string | null
}

/** A map of uniform name → uniform (classic or TSL). */
export type UniformMap = Record<string, UniformLike>

/** Per-uniform GUI hints, used when the uniform has no `gui` of its own. */
export type UniformGuiMap = Record<
  string,
  UniformGuiOptions | Record<string, UniformGuiOptions | undefined>
>

export type BuildUniformsConfigOptions = {
  exclude?: readonly string[]
  include?: readonly string[]
  gui?: UniformGuiMap
  /** Receives the prop paths of texture uniforms. */
  transientPaths?: TransientPropPath[]
  /** Prop path prefix of the uniforms compound, e.g. `material.uniforms`; `''` for top level. */
  pathPrefix: string
}

type Flagged = Record<string, unknown>

function hasFlag(value: unknown, flag: string): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Flagged)[flag] === true
  )
}

const isColor = (v: unknown): v is Color => hasFlag(v, 'isColor')
const isVector2 = (v: unknown): v is Vector2 => hasFlag(v, 'isVector2')
const isVector3 = (v: unknown): v is Vector3 => hasFlag(v, 'isVector3')
const isVector4 = (v: unknown): v is Vector4 => hasFlag(v, 'isVector4')

function isIntegerUniform(uniform: UniformLike): boolean {
  return uniform.nodeType === 'int' || uniform.nodeType === 'uint'
}

const RENDERER_OWNED_UNIFORMS = new Set([
  'fogColor',
  'fogNear',
  'fogFar',
  'fogDensity',
  'ambientLightColor',
  'lightProbe',
  'ltc_1',
  'ltc_2',
  'toneMappingExposure',
])

const RENDERER_OWNED_UNIFORM_PREFIX =
  /^(directional|point|spot|rectArea|hemisphere)(Light|Shadow)/

/**
 * Uniforms three's renderer fills in itself (fog, lights, tone mapping) on a
 * `ShaderMaterial`. Editing them would be overwritten on the next frame.
 */
export function isRendererOwnedUniform(name: string): boolean {
  return (
    RENDERER_OWNED_UNIFORMS.has(name) ||
    RENDERER_OWNED_UNIFORM_PREFIX.test(name)
  )
}

/** True for objects shaped like a uniform (`{value}`). */
export function isUniformLike(value: unknown): value is UniformLike {
  return typeof value === 'object' && value !== null && 'value' in value
}

function withGui(
  uniform: UniformLike,
  gui: UniformGuiMap | undefined,
  key: string,
) {
  if (uniform.gui || !gui?.[key]) return uniform as UniformWithGui
  return {value: uniform.value, gui: gui[key]} as UniformWithGui
}

function shouldTrack(
  key: string,
  exclude: readonly string[],
  include: readonly string[],
): boolean {
  if (exclude.includes(key)) return false
  if (include.length > 0 && !include.includes(key)) return false
  return true
}

function vectorConfig(
  vector: Record<string, number>,
  components: readonly string[],
  uniform: UniformWithGui,
  label: string,
) {
  const props: Record<string, unknown> = {}
  for (const component of components) {
    props[component] = types.number(vector[component], {
      label: component,
      ...numberTypeOptionsFromUniformGui(uniform, component),
    })
  }
  return types.compound(props as Parameters<typeof types.compound>[0], {label})
}

/**
 * Backstage prop config for a uniform map. Supports number (int/uint TSL
 * uniforms step by 1), boolean, Color, Vector2/3/4 and textures. Matrices,
 * arrays and node-valued uniforms are skipped.
 */
export function buildUniformsConfig(
  uniforms: UniformMap,
  options: BuildUniformsConfigOptions,
): Record<string, unknown> | undefined {
  const exclude = options.exclude ?? []
  const include = options.include ?? []
  const config: Record<string, unknown> = {}

  for (const key in uniforms) {
    if (!shouldTrack(key, exclude, include)) continue
    const raw = uniforms[key]
    if (!isUniformLike(raw)) continue

    const uniform = withGui(raw, options.gui, key)
    const value = uniform.value

    if (isUniformTextureProp(key, value, uniform)) {
      const defaultId =
        value && isTexture(value) ? textureToDefaultAssetId(value) : ''
      config[key] = types.image(defaultId, {label: key, persist: false})
      options.transientPaths?.push(
        options.pathPrefix ? `${options.pathPrefix}.${key}` : key,
      )
      continue
    }

    if (isUnsupportedUniformValue(value) || hasFlag(value, 'isNode')) continue

    if (isColor(value)) {
      Object.assign(config, buildColorProps(key, value))
    } else if (isVector2(value)) {
      config[key] = vectorConfig(
        value as unknown as Record<string, number>,
        ['x', 'y'],
        uniform,
        key,
      )
    } else if (isVector3(value)) {
      config[key] = vectorConfig(
        value as unknown as Record<string, number>,
        ['x', 'y', 'z'],
        uniform,
        key,
      )
    } else if (isVector4(value)) {
      config[key] = vectorConfig(
        value as unknown as Record<string, number>,
        ['x', 'y', 'z', 'w'],
        uniform,
        key,
      )
    } else if (typeof value === 'number') {
      config[key] = types.number(value, {
        label: key,
        ...numberTypeOptionsFromUniformGui(
          uniform,
          undefined,
          isIntegerUniform(raw) ? {nudgeMultiplier: 1} : undefined,
        ),
      })
    } else if (typeof value === 'boolean') {
      config[key] = types.boolean(value, {label: key})
    }
  }

  return Object.keys(config).length > 0 ? config : undefined
}

/**
 * Write Backstage values into a uniform map. Colors and vectors are updated in
 * place, so TSL nodes and shader programs keep the same value objects.
 */
export function applyUniforms(
  uniforms: UniformMap,
  values: Record<string, unknown>,
  applyTexture: TextureSlotApplier | undefined,
): void {
  for (const key in values) {
    const uniform = uniforms[key]
    const value = values[key]
    if (!isUniformLike(uniform)) {
      const colorKey = colorKeyOfHdrIntensity(key)
      const color = colorKey && uniforms[colorKey]?.value
      if (isColor(color) && typeof value === 'number') {
        applyHdrIntensity(color, value)
      }
      continue
    }

    const current = uniform.value

    if (
      isUniformTextureProp(key, current, uniform as UniformWithGui) &&
      (isBackstageImageAsset(value) || value === undefined)
    ) {
      if (!applyTexture) continue
      applyTexture(
        uniforms,
        key,
        value ?? {type: 'image', id: undefined},
        () => (isTexture(uniform.value) ? uniform.value : null),
        (texture) => {
          uniform.value = texture
        },
        undefined,
        {isTextureNode: hasFlag(uniform, 'isTextureNode')},
      )
      continue
    }

    if (value === null || value === undefined) continue

    if (isColor(current) && typeof value === 'object') {
      applyBackstageRgbaToColor(
        current,
        value as {r: number; g: number; b: number; a: number},
      )
    } else if (
      (isVector2(current) || isVector3(current) || isVector4(current)) &&
      typeof value === 'object'
    ) {
      const target = current as unknown as Record<string, number>
      const source = value as Record<string, unknown>
      for (const component of ['x', 'y', 'z', 'w']) {
        if (typeof source[component] === 'number' && component in target) {
          target[component] = source[component] as number
        }
      }
    } else if (typeof current === 'number' && typeof value === 'number') {
      if (isIntegerUniform(uniform)) {
        const rounded = Math.round(value)
        uniform.value =
          uniform.nodeType === 'uint' ? Math.max(0, rounded) : rounded
      } else {
        uniform.value = value
      }
    } else if (typeof current === 'boolean' && typeof value === 'boolean') {
      uniform.value = value
    }
  }
}
