import {types} from '@unseenco/backstage'
import {SRGBColorSpace} from 'three'
import {gradientTexture} from './gradientTexture'

const gradient = (...colors: string[]) =>
  types.gradient(colors.map((color, i) => ({color, at: i / 2}))).default

test('draws the gradient from left to right, and again in the same texture', () => {
  const texture = gradientTexture(gradient('#ff0000', '#ffffff00', '#0000ff'))
  const {data, width, height} = texture.image
  const pixel = (x: number) => Array.from(data!.slice(x * 4, x * 4 + 4))
  expect([width, height, texture.colorSpace]).toEqual([256, 1, SRGBColorSpace])
  expect(pixel(0)).toEqual([255, 0, 0, 254])
  // Fades out without turning white
  expect(pixel(64)).toEqual([255, 0, 0, 127])
  expect(pixel(255)).toEqual([0, 0, 255, 254])

  const {version} = texture
  expect(gradientTexture(gradient('#0f0', '#0f0'), texture)).toBe(texture)
  expect(texture.version).toBe(version + 1)
  expect(pixel(128)).toEqual([0, 255, 0, 255])
})
