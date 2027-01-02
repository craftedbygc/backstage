import type {Gradient} from '@unseenco/backstage'
import {sampleGradient} from '@unseenco/backstage'
import {DataTexture, LinearFilter, SRGBColorSpace} from 'three'

const WIDTH = 256

/**
 * The value of a `types.gradient()` prop as a texture, 256 pixels wide and one
 * high: for a sky, or a ramp in a shader. The start of the
 * gradient is at the left, `u = 0`.
 *
 * Pass the texture it returned before to write to that one, so that nothing has
 * to be assigned again.
 *
 * @example
 * ```ts
 * import {gradientTexture} from '@unseenco/backstage/threejs'
 *
 * const ramp = gradientTexture(look.value.colors)
 * material.uniforms.ramp.value = ramp
 * look.onValuesChange(({colors}) => gradientTexture(colors, ramp))
 * ```
 */
export function gradientTexture(
  gradient: Gradient,
  texture: DataTexture = createTexture(),
): DataTexture {
  const data = texture.image.data as Uint8Array
  for (let x = 0; x < WIDTH; x++) {
    const {r, g, b, a} = sampleGradient(gradient, (x + 0.5) / WIDTH)
    data.set(
      [r, g, b, a].map((channel) => Math.round(channel * 255)),
      x * 4,
    )
  }
  texture.needsUpdate = true
  return texture
}

function createTexture() {
  const texture = new DataTexture(new Uint8Array(WIDTH * 4), WIDTH, 1)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  return texture
}
