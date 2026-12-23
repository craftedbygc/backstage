import {types} from '@unseenco/backstage'
import type {Object3D} from 'three'

export type MorphValues = Record<string, number | undefined>

export type BuildMorphPropsOptions = {
  exclude?: readonly string[]
  /** Only these morph targets, when set. */
  include?: readonly string[]
}

type Morphable = {
  morphTargetDictionary?: Record<string, number>
  morphTargetInfluences?: number[]
}

/** Prop paths are joined with dots, so a morph target's name can't have any. */
const toPropKey = (name: string) => name.replace(/\./g, '_')

/** `morphs` compound: how far each named morph target is applied. */
export function buildMorphProps(
  object: Object3D,
  options: BuildMorphPropsOptions = {},
): {
  config: Record<string, unknown> | undefined
  applier: (target: Object3D, values: MorphValues) => void
} {
  const exclude = options.exclude ?? []
  const include = options.include ?? []
  const {morphTargetDictionary, morphTargetInfluences} = object as Morphable

  const config: Record<string, unknown> = {}
  const indexes = new Map<string, number>()
  if (morphTargetDictionary && morphTargetInfluences) {
    for (const [name, index] of Object.entries(morphTargetDictionary)) {
      const key = toPropKey(name)
      if (exclude.includes(name) || exclude.includes(key)) continue
      if (include.length > 0 && !include.includes(name)) continue
      if (indexes.has(key) || !(index in morphTargetInfluences)) continue
      indexes.set(key, index)
      config[key] = types.number(morphTargetInfluences[index], {
        label: name.trim() || key,
        range: [0, 1],
        nudgeMultiplier: 0.01,
      })
    }
  }

  if (indexes.size === 0) return {config: undefined, applier: () => {}}

  return {
    config,
    applier(target, values) {
      const influences = (target as Morphable).morphTargetInfluences
      if (!influences) return
      for (const [key, value] of Object.entries(values)) {
        const index = indexes.get(key)
        if (index !== undefined && typeof value === 'number') {
          influences[index] = value
        }
      }
    },
  }
}
