import {types} from '@unseenco/backstage'
import type {Object3D} from 'three'

export type RenderingValues = {
  castShadow?: boolean
  receiveShadow?: boolean
  renderOrder?: number
}

export type BuildRenderingPropsOptions = {
  exclude?: readonly string[]
  /** Only these keys, when set. */
  include?: readonly string[]
}

/** True for objects that are drawn: meshes, lines, points and sprites. */
export function isRenderableObject(object: Object3D): boolean {
  const flags = object as unknown as Record<string, unknown>
  return (
    flags.isMesh === true ||
    flags.isLine === true ||
    flags.isPoints === true ||
    flags.isSprite === true
  )
}

/** `rendering` compound: shadow flags and render order. */
export function buildRenderingProps(
  object: Object3D,
  options: BuildRenderingPropsOptions = {},
): {
  config: Record<string, unknown> | undefined
  applier: (target: Object3D, values: RenderingValues) => void
} {
  const exclude = options.exclude ?? []
  const include = options.include ?? []
  const track = (key: string) =>
    !exclude.includes(key) && (include.length === 0 || include.includes(key))

  if (!isRenderableObject(object)) {
    return {config: undefined, applier: () => {}}
  }

  const props: Record<string, unknown> = {}
  if (track('castShadow')) props.castShadow = types.boolean(object.castShadow)
  if (track('receiveShadow')) {
    props.receiveShadow = types.boolean(object.receiveShadow)
  }
  if (track('renderOrder')) {
    props.renderOrder = types.number(object.renderOrder, {nudgeMultiplier: 1})
  }

  if (Object.keys(props).length === 0) {
    return {config: undefined, applier: () => {}}
  }

  return {
    config: props,
    applier: (target, values) => {
      if (props.castShadow && typeof values.castShadow === 'boolean') {
        target.castShadow = values.castShadow
      }
      if (props.receiveShadow && typeof values.receiveShadow === 'boolean') {
        target.receiveShadow = values.receiveShadow
      }
      if (props.renderOrder && typeof values.renderOrder === 'number') {
        target.renderOrder = Math.round(values.renderOrder)
      }
    },
  }
}
