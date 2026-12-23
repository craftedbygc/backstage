import {LinearMipmapLinearFilter, Texture} from 'three'
import {
  applyChannel,
  flipRows,
  getPreviewAvailability,
  getPreviewLevels,
  levelSize,
  unpadRows,
} from './sceneInspectorTexturePreview'

const image = (w: number, h: number, extra: Partial<Texture> = {}) =>
  Object.assign(new Texture({width: w, height: h} as never), extra)

describe('preview pixels', () => {
  it('drops row padding', () => {
    const padded = Uint8Array.from([1, 2, 3, 4, 9, 9, 5, 6, 7, 8, 9, 9])
    expect(Array.from(unpadRows(padded, 1, 2, 6).slice(0, 8))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ])
  })

  it('flips rows', () => {
    const data = Uint8ClampedArray.from([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3])
    flipRows(data, 1, 3)
    expect(Array.from(data)).toEqual([3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1])
  })

  it('selects channels as grey and shows alpha over a checkerboard', () => {
    const rgba = Uint8ClampedArray.from([10, 20, 30, 255, 200, 200, 200, 0])
    expect(Array.from(applyChannel(rgba, 2, 1, 'g'))).toEqual([
      20, 20, 20, 255, 200, 200, 200, 255,
    ])
    expect(Array.from(applyChannel(rgba, 2, 1, 'a').slice(0, 3))).toEqual([
      255, 255, 255,
    ])
    const rgb = applyChannel(rgba, 2, 1, 'rgb')
    expect(Array.from(rgb.slice(0, 3))).toEqual([10, 20, 30])
    // Fully transparent: the checker shows, not the colour.
    expect(rgb[4]).not.toBe(200)
    expect(rgb[7]).toBe(255)
  })
})

describe('levels and availability', () => {
  it('has one level without a mip chain and starts below 1024 px for big textures', () => {
    expect(getPreviewLevels(image(512, 512, {generateMipmaps: false}))).toEqual(
      {
        min: 0,
        max: 0,
      },
    )
    const big = image(4096, 2048, {
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    })
    expect(getPreviewLevels(big)).toEqual({min: 2, max: 12})
    expect(levelSize(big, 2)).toEqual({width: 1024, height: 512})
    expect(levelSize(big, 12)).toEqual({width: 1, height: 1})
  })

  it('refuses cube, volume and empty textures with a message', () => {
    expect(getPreviewAvailability(image(4, 4))).toEqual({ok: true})
    expect(
      getPreviewAvailability(Object.assign(image(4, 4), {isCubeTexture: true})),
    ).toEqual({ok: false, message: 'No preview for cube textures'})
    expect(getPreviewAvailability(new Texture()).ok).toBe(false)
  })
})
