import {types} from '@unseenco/backstage'
import {ClampToEdgeWrapping, RepeatWrapping} from 'three'
import type {Material, Texture} from 'three'
import {assignComponents} from './changedValues'
import {isTexture, MATERIAL_TEXTURE_PROPS} from './textureUtils'

const SUFFIX = 'Transform'

/** Slots that aren't sampled with the mesh's UVs. */
const WITHOUT_UVS = new Set<string>(['envMap', 'matcap', 'gradientMap'])

type Xy = {x: number; y: number}

const vector = ({x, y}: Xy) => ({
  x: types.number(x, {nudgeMultiplier: 0.01}),
  y: types.number(y, {nudgeMultiplier: 0.01}),
})

const textureIn = (material: Material, slot: string): Texture | undefined => {
  const value = (material as unknown as Record<string, unknown>)[slot]
  return isTexture(value) ? value : undefined
}

/** `<slot>Transform` props: the repeat and offset of the textures a material has. */
export function buildTextureTransformProps(
  material: Material,
  track: (slot: string) => boolean,
): Record<string, unknown> {
  const config: Record<string, unknown> = {}
  for (const slot of MATERIAL_TEXTURE_PROPS) {
    if (WITHOUT_UVS.has(slot) || !track(slot)) continue
    const texture = textureIn(material, slot)
    if (!texture) continue
    config[slot + SUFFIX] = types.compound(
      {
        repeat: types.compound(vector(texture.repeat)),
        offset: types.compound(vector(texture.offset)),
      },
      {label: `${slot} transform`},
    )
  }
  return config
}

/** The texture slot when `key` is its `<slot>Transform` prop. */
export function slotOfTextureTransform(key: string): string | undefined {
  if (!key.endsWith(SUFFIX)) return undefined
  const slot = key.slice(0, -SUFFIX.length)
  return (MATERIAL_TEXTURE_PROPS as readonly string[]).includes(slot)
    ? slot
    : undefined
}

export function applyTextureTransform(
  material: Material,
  slot: string,
  values: {repeat?: Partial<Xy>; offset?: Partial<Xy>},
): void {
  const texture = textureIn(material, slot)
  if (!texture) return

  const before = [...texture.repeat.toArray(), ...texture.offset.toArray()]
  if (values.repeat) assignComponents(texture.repeat, values.repeat)
  if (values.offset) assignComponents(texture.offset, values.offset)
  const after = [...texture.repeat.toArray(), ...texture.offset.toArray()]
  if (before.every((value, i) => value === after[i])) return

  if (!texture.matrixAutoUpdate) texture.updateMatrix()

  // A clamped texture would smear its edge as soon as it moves or repeats.
  if (
    texture.wrapS === ClampToEdgeWrapping ||
    texture.wrapT === ClampToEdgeWrapping
  ) {
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.needsUpdate = true
  }
}
