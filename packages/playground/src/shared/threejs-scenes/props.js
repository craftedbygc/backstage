import {types} from '@unseenco/backstage'
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  CineonToneMapping,
  LinearToneMapping,
  NeutralToneMapping,
  NoToneMapping,
  ReinhardToneMapping,
} from 'three'
import {SRGBColorSpace} from 'three'
import {num} from '../../kit/props'

/**
 * Props the three scenes share. What is in each scene is written beside it;
 * this is only the plumbing: a table of numbers becomes an object, and the
 * picture's exposure becomes a `Look` the render loop reads.
 */

/** Rows of `[key, value, min, max, label?]`, as the props of an object. */
export const numbers = (table) =>
  Object.fromEntries(
    table.map(([key, value, min, max, label]) => [
      key,
      num(value, min, max, label),
    ]),
  )

/**
 * Writes `values[key]` into the `{value}` of every uniform map that has `key`.
 * The reflector clones its uniforms, so the sky and the water each need it.
 */
export function setUniforms(maps, values, table) {
  for (const [key] of table) {
    for (const map of maps) {
      if (map[key]) map[key].value = values[key]
    }
  }
}

const tones = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  filmic: CineonToneMapping,
  reinhard: ReinhardToneMapping,
  linear: LinearToneMapping,
  none: NoToneMapping,
}

/** `Look`: the exposure and tone of the whole picture, and its bloom if it has one. */
export function addLook(sheet, bloom) {
  return sheet.object('Look', {
    exposure: num(1, 0, 4),
    tone: types.stringLiteral('neutral', {
      neutral: 'Neutral',
      aces: 'ACES',
      agx: 'AgX',
      filmic: 'Filmic',
      reinhard: 'Reinhard',
      linear: 'Linear',
      none: 'None',
    }),
    ...(bloom && {
      bloom: num(bloom.strength, 0, 3),
      bloomRadius: num(bloom.radius, 0, 1),
      bloomThreshold: num(bloom.threshold, 0, 3),
    }),
  })
}

/** Applies a scene's `Look` to the renderer and the bloom pass. */
export function applyLook({value}, renderer, bloom) {
  renderer.toneMapping = tones[value.tone]
  renderer.toneMappingExposure = value.exposure
  if (value.bloom === undefined) return
  bloom.strength = value.bloom
  bloom.radius = value.bloomRadius
  bloom.threshold = value.bloomThreshold
}

/** A colour prop that starts as exactly this `Color`, however it was made. */
export const colorProp = (color) => {
  const {r, g, b} = color.getRGB({r: 0, g: 0, b: 0}, SRGBColorSpace)
  return types.rgba({r, g, b, a: 1})
}
