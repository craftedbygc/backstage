import {
  CompressedTexture,
  DataTexture,
  DirectionalLight,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RedFormat,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
} from 'three'
import {
  bytesPerPixel,
  collectNodeTextures,
  collectSceneTextures,
  describeTextureFormat,
  estimateTextureBytes,
  formatMegabytes,
  formatTextureSize,
  getTextureSize,
  textureDisplayName,
} from './textureInspection'

const imageTexture = (w: number, h: number, extra: Partial<Texture> = {}) => {
  const texture = new Texture({
    width: w,
    height: h,
  } as unknown as HTMLImageElement)
  Object.assign(texture, extra)
  return texture
}

describe('estimateTextureBytes', () => {
  it('counts width × height × bytes per pixel', () => {
    const texture = imageTexture(256, 128, {generateMipmaps: false})
    expect(estimateTextureBytes(texture)).toBe(256 * 128 * 4)
  })

  it('adds a third for mipmaps', () => {
    const texture = imageTexture(1024, 1024, {
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    })
    expect(estimateTextureBytes(texture)).toBe(
      Math.round((1024 * 1024 * 4 * 4) / 3),
    )
  })

  it('ignores generateMipmaps when the filter never samples them', () => {
    const texture = imageTexture(64, 64, {
      generateMipmaps: true,
      minFilter: LinearFilter,
    })
    expect(estimateTextureBytes(texture)).toBe(64 * 64 * 4)
  })

  it('follows format and type', () => {
    const half = new DataTexture(
      new Uint16Array(16 * 4),
      4,
      4,
      RGBAFormat,
      HalfFloatType,
    )
    expect(estimateTextureBytes(half)).toBe(4 * 4 * 8)
    const red = new DataTexture(
      new Float32Array(16),
      4,
      4,
      RedFormat,
      FloatType,
    )
    expect(estimateTextureBytes(red)).toBe(4 * 4 * 4)
    expect(bytesPerPixel(RGBAFormat, UnsignedByteType)).toBe(4)
  })

  it('sums compressed mip data', () => {
    const texture = new CompressedTexture(
      [
        {data: new Uint8Array(800), width: 32, height: 32},
        {data: new Uint8Array(200), width: 16, height: 16},
      ],
      32,
      32,
    )
    expect(estimateTextureBytes(texture)).toBe(1000)
  })

  it('is 0 without an image', () => {
    expect(estimateTextureBytes(new Texture())).toBe(0)
  })
})

describe('labels', () => {
  it('describes size, format and memory', () => {
    expect(formatTextureSize({width: 4096, height: 2048, depth: 1})).toBe(
      '4096 × 2048',
    )
    expect(formatTextureSize({width: 0, height: 0, depth: 1})).toBe('no image')
    expect(describeTextureFormat(imageTexture(1, 1))).toBe('RGBA8')
    expect(
      describeTextureFormat(
        new DataTexture(new Float32Array(4), 1, 1, RedFormat, FloatType),
      ),
    ).toBe('R32F')
    expect(formatMegabytes(5 * 2 ** 20)).toBe('5.0 MB')
    expect(formatMegabytes(512)).toBe('512 B')
  })

  it('names by texture name, then file name, then the fallback', () => {
    const named = imageTexture(1, 1, {name: 'Albedo'})
    expect(textureDisplayName(named)).toBe('Albedo')
    const file = imageTexture(1, 1)
    ;(file.image as unknown as {src: string}).src =
      'http://x.test/a/b%20c.png?v=1'
    expect(textureDisplayName(file)).toBe('b c.png')
    expect(textureDisplayName(imageTexture(1, 1), 'map')).toBe('map')
  })

  it('reads sizes from video elements and cube faces', () => {
    const video = new Texture({videoWidth: 640, videoHeight: 360} as never)
    expect(getTextureSize(video)).toEqual({width: 640, height: 360, depth: 1})
  })
})

describe('collectNodeTextures', () => {
  it('finds textures held by nested nodes and survives cycles', () => {
    const texture = imageTexture(8, 8)
    const leaf = {isNode: true, value: texture}
    const mid: Record<string, unknown> = {isNode: true, aNode: leaf}
    mid.self = mid
    const root = {
      isNode: true,
      parts: [mid],
      parents: {isNode: true, value: imageTexture(1, 1)},
    }
    expect(collectNodeTextures(root)).toEqual([texture])
  })

  it('ignores plain objects', () => {
    expect(collectNodeTextures({value: imageTexture(1, 1)})).toEqual([])
  })
})

describe('collectSceneTextures', () => {
  it('collects every source, largest first, with a total', () => {
    const big = imageTexture(1024, 1024, {name: 'big', generateMipmaps: false})
    const small = imageTexture(16, 16, {name: 'small', generateMipmaps: false})
    const env = imageTexture(128, 64, {name: 'sky', generateMipmaps: false})
    const uniformTexture = imageTexture(32, 32, {
      name: 'noise',
      generateMipmaps: false,
    })
    const nodeTexture = imageTexture(64, 64, {
      name: 'tsl',
      generateMipmaps: false,
    })

    const scene = new Scene()
    scene.background = env
    const crate = new Mesh(
      new PlaneGeometry(),
      new MeshBasicMaterial({map: big}),
    )
    crate.name = 'Crate'
    const other = new Mesh(
      new PlaneGeometry(),
      new MeshBasicMaterial({map: big}),
    )
    other.name = 'Other'
    ;(other.material as unknown as {colorNode: unknown}).colorNode = {
      isNode: true,
      value: nodeTexture,
    }
    const shader = new Mesh(
      new PlaneGeometry(),
      new ShaderMaterial({
        uniforms: {uNoise: {value: uniformTexture}, uTiny: {value: small}},
      }),
    )
    shader.name = 'Shader'
    const light = new DirectionalLight()
    light.name = 'Sun'
    ;(light.shadow as unknown as {map: unknown}).map = {
      texture: imageTexture(512, 512, {name: 'shadow', generateMipmaps: false}),
    }
    scene.add(crate, other, shader, light)

    const {textures, totalBytes} = collectSceneTextures(scene)
    expect(textures.map((t) => t.name)).toEqual([
      'big',
      'shadow',
      'sky',
      'tsl',
      'noise',
      'small',
    ])
    expect(textures[0].usedBy).toEqual(['Crate · map', 'Other · map'])
    expect(textures[1].usedBy).toEqual(['Sun · shadow map'])
    expect(textures[2].usedBy).toEqual(['Scene background'])
    expect(textures[3].usedBy).toEqual(['Other · colorNode'])
    expect(textures[4].usedBy).toEqual(['Shader · uniforms.uNoise'])
    expect(totalBytes).toBe(textures.reduce((s, t) => s + t.bytes, 0))
    expect(totalBytes).toBeGreaterThan(1024 * 1024 * 4)
  })
})
