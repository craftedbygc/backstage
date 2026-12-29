import type {DataTexture} from 'three'
import {DataUtils} from 'three'
import {loadHdr} from './hdrFile'

type Pixels = {width: number; height: number; data: Uint8ClampedArray}

/** Enough of the light above 1 to tell a lamp from a white wall. */
const toneMap = (light: number) =>
  Math.pow(Math.max(light, 0) / (1 + Math.max(light, 0)), 1 / 2.2) * 255

/** A small picture of an HDR image, from half-float RGBA with the top row first. */
export function toPreview(
  source: {width: number; height: number; data: ArrayLike<number>},
  width: number,
  height: number,
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const fromY = Math.floor(((y + 0.5) / height) * source.height)
    for (let x = 0; x < width; x++) {
      const fromX = Math.floor(((x + 0.5) / width) * source.width)
      const from = (fromY * source.width + fromX) * 4
      const to = (y * width + x) * 4
      for (let c = 0; c < 3; c++) {
        data[to + c] = toneMap(DataUtils.fromHalfFloat(source.data[from + c]))
      }
      data[to + 3] = 255
    }
  }
  return {width, height, data}
}

const previews = new Map<string, Promise<Pixels>>()

/** Kept, because a file is several MB and the control mounts often. */
export function loadHdrPreview(url: string): Promise<Pixels> {
  let preview = previews.get(url)
  if (!preview) {
    preview = loadHdr(url).then((texture: DataTexture) => {
      const {image} = texture
      texture.dispose()
      return toPreview(image as never, 96, 48)
    })
    previews.set(url, preview)
    preview.catch(() => previews.delete(url))
  }
  return preview
}
