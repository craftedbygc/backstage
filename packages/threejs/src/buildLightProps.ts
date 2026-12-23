import {types} from '@unseenco/backstage'
import type {Color, Light, Object3D} from 'three'
import {angle} from './angleProps'
import {assignComponents} from './changedValues'
import {applyBackstageRgbaToColor, colorToBackstageRgba} from './colorUtils'

type Rgba = {r: number; g: number; b: number; a: number}
type Xyz = {x?: number; y?: number; z?: number}

export type LightValues = {
  color?: Rgba
  groundColor?: Rgba
  intensity?: number
  distance?: number
  angle?: number
  penumbra?: number
  decay?: number
  width?: number
  height?: number
  target?: Xyz
  castShadow?: boolean
  shadow?: {
    intensity?: number
    bias?: number
    normalBias?: number
    radius?: number
  }
}

export type BuildLightPropsOptions = {
  exclude?: readonly string[]
  /** Only these keys, when set. */
  include?: readonly string[]
}

type LightLike = Record<string, unknown> & Object3D

const isNumber = (value: unknown): value is number => typeof value === 'number'

const isColor = (value: unknown): value is Color =>
  typeof value === 'object' &&
  value !== null &&
  (value as {isColor?: boolean}).isColor === true

export function isLightObject(object: Object3D): object is Light {
  return (object as unknown as {isLight?: boolean}).isLight === true
}

/**
 * Transform keys that do nothing for a light, so they are left out of its
 * Backstage object: directional and spot lights aim at their `target`, point
 * lights are round, and ambient lights and probes have no position at all.
 */
export function getLightTransformExclude(object: Object3D): string[] {
  const flags = object as unknown as Record<string, unknown>
  if (flags.isAmbientLight === true || flags.isLightProbe === true) {
    return ['position', 'rotation', 'scale']
  }
  if (
    flags.isDirectionalLight === true ||
    flags.isSpotLight === true ||
    flags.isPointLight === true ||
    flags.isHemisphereLight === true
  ) {
    return ['rotation', 'scale']
  }
  return []
}

/**
 * `light` compound: colour, intensity, range, cone, target and shadow settings,
 * for whichever of them the light has.
 */
export function buildLightProps(
  light: Object3D,
  options: BuildLightPropsOptions = {},
): {
  config: Record<string, unknown> | undefined
  applier: (target: Object3D, values: LightValues) => void
} {
  const exclude = options.exclude ?? []
  const include = options.include ?? []
  const track = (key: string) =>
    !exclude.includes(key) && (include.length === 0 || include.includes(key))

  if (!isLightObject(light)) {
    return {config: undefined, applier: () => {}}
  }

  const source = light as unknown as LightLike
  const props: Record<string, unknown> = {}
  const isProbe = (light as unknown as {isLightProbe?: boolean}).isLightProbe

  const number = (key: string, extra: Record<string, unknown> = {}) => {
    const value = source[key]
    if (!track(key) || !isNumber(value)) return
    props[key] = types.number(value, {nudgeMultiplier: 0.01, ...extra})
  }

  if (!isProbe && track('color') && isColor(source.color)) {
    props.color = types.rgba(colorToBackstageRgba(source.color), {
      label: 'color',
    })
  }
  if (!isProbe && track('groundColor') && isColor(source.groundColor)) {
    props.groundColor = types.rgba(colorToBackstageRgba(source.groundColor), {
      label: 'groundColor',
    })
  }

  number('intensity', {range: [0, Infinity]})
  if (!isProbe) {
    number('distance', {range: [0, Infinity]})
    if (track('angle') && isNumber(source.angle)) {
      props.angle = angle(source.angle, {range: [0, Math.PI / 2]})
    }
    number('penumbra', {range: [0, 1]})
    number('decay', {range: [0, Infinity]})
    number('width', {range: [0, Infinity]})
    number('height', {range: [0, Infinity]})
  }

  const target = source.target as Object3D | undefined
  const hasTarget =
    (light as unknown as {isDirectionalLight?: boolean}).isDirectionalLight ||
    (light as unknown as {isSpotLight?: boolean}).isSpotLight
  // A target that is part of the scene is moved with the scene graph instead.
  if (track('target') && hasTarget && target && !target.parent) {
    props.target = {
      x: types.number(target.position.x, {nudgeMultiplier: 0.01}),
      y: types.number(target.position.y, {nudgeMultiplier: 0.01}),
      z: types.number(target.position.z, {nudgeMultiplier: 0.01}),
    }
  }

  const shadow = source.shadow as Record<string, unknown> | undefined
  const supportsShadow = shadow !== undefined && shadow !== null
  if (supportsShadow && track('castShadow')) {
    props.castShadow = types.boolean(light.castShadow)
  }
  if (supportsShadow && light.castShadow && track('shadow')) {
    const shadowProps: Record<string, unknown> = {}
    if ('intensity' in shadow && isNumber(shadow.intensity)) {
      shadowProps.intensity = types.number(shadow.intensity, {
        range: [0, 1],
        nudgeMultiplier: 0.01,
      })
    }
    if (isNumber(shadow.bias)) {
      shadowProps.bias = types.number(shadow.bias, {
        nudgeMultiplier: 0.0001,
      })
    }
    if ('normalBias' in shadow && isNumber(shadow.normalBias)) {
      shadowProps.normalBias = types.number(shadow.normalBias, {
        nudgeMultiplier: 0.01,
      })
    }
    if (isNumber(shadow.radius)) {
      shadowProps.radius = types.number(shadow.radius, {
        range: [0, Infinity],
        nudgeMultiplier: 0.1,
      })
    }
    if (Object.keys(shadowProps).length > 0) props.shadow = shadowProps
  }

  if (Object.keys(props).length === 0) {
    return {config: undefined, applier: () => {}}
  }

  const applier = (targetObject: Object3D, values: LightValues) => {
    const lightTarget = targetObject as unknown as LightLike

    for (const key of ['color', 'groundColor'] as const) {
      const current = lightTarget[key]
      if (props[key] && values[key] && isColor(current)) {
        applyBackstageRgbaToColor(current, values[key] as Rgba)
      }
    }

    for (const key of [
      'intensity',
      'distance',
      'angle',
      'penumbra',
      'decay',
      'width',
      'height',
    ] as const) {
      const next = values[key]
      if (props[key] && isNumber(next)) {
        lightTarget[key] = next
      }
    }

    const aim = lightTarget.target as Object3D | undefined
    if (props.target && values.target && aim) {
      assignComponents(aim.position, values.target)
      aim.updateMatrixWorld()
    }

    if (props.castShadow && typeof values.castShadow === 'boolean') {
      targetObject.castShadow = values.castShadow
    }

    const targetShadow = lightTarget.shadow as
      Record<string, unknown> | undefined
    if (props.shadow && values.shadow && targetShadow) {
      for (const key of [
        'intensity',
        'bias',
        'normalBias',
        'radius',
      ] as const) {
        const next = values.shadow[key]
        if ((props.shadow as Record<string, unknown>)[key] && isNumber(next)) {
          targetShadow[key] = next
        }
      }
    }
  }

  return {config: props, applier}
}
