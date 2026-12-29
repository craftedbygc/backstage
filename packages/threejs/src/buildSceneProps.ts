import type {ISheet} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {Color, Object3D, Scene} from 'three'
import {eulerProps} from './angleProps'
import {assignComponents} from './changedValues'
import {applyBackstageRgbaToColor, colorToBackstageRgba} from './colorUtils'
import {applyEnvironmentFile} from './environmentMap'
import type {FileValue} from './environmentMap'
import {hdrFile} from './hdrFile'

type Rgba = {r: number; g: number; b: number; a: number}
type Xyz = {x: number; y: number; z: number}

export type SceneValues = {
  background?: Rgba
  backgroundIntensity?: number
  backgroundBlurriness?: number
  environment?: FileValue
  environmentIntensity?: number
  backgroundRotation?: Partial<Xyz>
  environmentRotation?: Partial<Xyz>
  fog?: {color?: Rgba; near?: number; far?: number; density?: number}
}

export type BuildScenePropsOptions = {
  exclude?: readonly string[]
  /** Only these keys, when set. */
  include?: readonly string[]
  /** Where the files of the scene's props are. Without it, it has none. */
  project?: ISheet['project']
}

type SceneLike = Record<string, unknown> & Object3D

const isNumber = (value: unknown): value is number => typeof value === 'number'

const isColor = (value: unknown): value is Color =>
  typeof value === 'object' &&
  value !== null &&
  (value as {isColor?: boolean}).isColor === true

const isEuler = (value: unknown): value is Xyz =>
  typeof value === 'object' &&
  value !== null &&
  (value as {isEuler?: boolean}).isEuler === true

export function isSceneObject(object: Object3D): boolean {
  return (object as unknown as {isScene?: boolean}).isScene === true
}

/**
 * `scene` compound: background, environment and fog of a `Scene`. Colours are
 * edited in place; fog is the fog the scene has when it is registered.
 * `environment` is an `.hdr` file that replaces the scene's environment map.
 */
export function buildSceneProps(
  scene: Object3D,
  options: BuildScenePropsOptions = {},
): {
  config: Record<string, unknown> | undefined
  applier: (target: Object3D, values: SceneValues) => void
} {
  const exclude = options.exclude ?? []
  const include = options.include ?? []
  const track = (key: string) =>
    !exclude.includes(key) && (include.length === 0 || include.includes(key))

  if (!isSceneObject(scene)) {
    return {config: undefined, applier: () => {}}
  }

  const source = scene as unknown as SceneLike
  const props: Record<string, unknown> = {}

  if (track('background') && isColor(source.background)) {
    props.background = types.rgba(colorToBackstageRgba(source.background), {
      label: 'background',
    })
  }

  const number = (key: string, extra: Record<string, unknown> = {}) => {
    const value = source[key]
    if (!track(key) || !isNumber(value)) return
    props[key] = types.number(value, {nudgeMultiplier: 0.01, ...extra})
  }
  number('backgroundIntensity', {range: [0, Infinity]})
  number('backgroundBlurriness', {range: [0, 1]})
  const {project} = options
  if (track('environment') && project) {
    props.environment = hdrFile('', {label: 'environment'})
  }
  number('environmentIntensity', {range: [0, Infinity]})

  for (const key of ['backgroundRotation', 'environmentRotation'] as const) {
    if (track(key) && isEuler(source[key])) {
      props[key] = types.compound(eulerProps(source[key] as Xyz), {
        label: key,
      })
    }
  }

  const fog = source.fog as Record<string, unknown> | null | undefined
  let fogKind: 'linear' | 'exp2' | undefined
  if (track('fog') && fog && isColor(fog.color)) {
    const fogProps: Record<string, unknown> = {
      color: types.rgba(colorToBackstageRgba(fog.color), {label: 'color'}),
    }
    if (isNumber(fog.near) && isNumber(fog.far)) {
      fogKind = 'linear'
      fogProps.near = types.number(fog.near, {
        range: [0, Infinity],
        nudgeMultiplier: 0.1,
      })
      fogProps.far = types.number(fog.far, {
        range: [0, Infinity],
        nudgeMultiplier: 0.1,
      })
    } else if (isNumber(fog.density)) {
      fogKind = 'exp2'
      fogProps.density = types.number(fog.density, {
        range: [0, Infinity],
        nudgeMultiplier: 0.0001,
      })
    }
    if (fogKind) props.fog = types.compound(fogProps as never, {label: 'fog'})
  }

  if (Object.keys(props).length === 0) {
    return {config: undefined, applier: () => {}}
  }

  const applier = (target: Object3D, values: SceneValues) => {
    const targetScene = target as unknown as SceneLike

    if (props.background && values.background) {
      const current = targetScene.background
      if (isColor(current))
        applyBackstageRgbaToColor(current, values.background)
    }

    for (const key of [
      'backgroundIntensity',
      'backgroundBlurriness',
      'environmentIntensity',
    ] as const) {
      const next = values[key]
      if (props[key] && isNumber(next)) targetScene[key] = next
    }

    for (const key of ['backgroundRotation', 'environmentRotation'] as const) {
      const next = values[key]
      const current = targetScene[key]
      if (props[key] && next && isEuler(current)) {
        assignComponents(current, next)
      }
    }

    if (props.environment && values.environment && project) {
      void applyEnvironmentFile(target as Scene, values.environment, project)
    }

    const currentFog = targetScene.fog as Record<string, unknown> | null
    if (props.fog && values.fog && currentFog) {
      if (values.fog.color && isColor(currentFog.color)) {
        applyBackstageRgbaToColor(currentFog.color, values.fog.color)
      }
      if (fogKind === 'linear') {
        if (isNumber(values.fog.near) && 'near' in currentFog) {
          currentFog.near = values.fog.near
        }
        if (isNumber(values.fog.far) && 'far' in currentFog) {
          currentFog.far = values.fog.far
        }
      } else if (isNumber(values.fog.density) && 'density' in currentFog) {
        currentFog.density = values.fog.density
      }
    }
  }

  return {config: props, applier}
}
