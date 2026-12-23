import {
  EquirectangularReflectionMapping,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three'
import {
  copyTextureSettings,
  createTextureSlotApplier,
  isMaterialTextureProp,
  isUniformTextureProp,
  textureToDefaultAssetId,
  __testOnly_setTextureRepeatWrapping,
} from './textureUtils'

describe('textureUtils', () => {
  describe('isMaterialTextureProp', () => {
    it('returns true for assigned textures', () => {
      const material = new MeshStandardMaterial()
      const texture = new Texture()
      material.map = texture

      expect(isMaterialTextureProp(material, 'map', texture)).toBe(true)
    })

    it('returns true for null texture slots on the material', () => {
      const material = new MeshStandardMaterial()
      material.map = null

      expect(isMaterialTextureProp(material, 'map', null)).toBe(true)
    })

    it('returns false for non-texture null properties', () => {
      const material = new MeshStandardMaterial()

      expect(isMaterialTextureProp(material, 'color', null)).toBe(false)
    })
  })

  describe('isUniformTextureProp', () => {
    it('returns true for texture uniform values', () => {
      const texture = new Texture()
      expect(isUniformTextureProp('uDiffuseMap', texture)).toBe(true)
    })

    it('returns true for null uniforms with texture-like names', () => {
      expect(isUniformTextureProp('uDiffuseMap', null)).toBe(true)
      expect(isUniformTextureProp('tDiffuse', null)).toBe(true)
    })

    it('returns false for null non-texture uniforms', () => {
      expect(isUniformTextureProp('uTime', null)).toBe(false)
    })

    it('returns true when gui declares a texture uniform', () => {
      expect(
        isUniformTextureProp('uCustom', null, {
          value: null,
          gui: {type: 'texture'},
        }),
      ).toBe(true)
    })
  })

  describe('copyTextureSettings', () => {
    it('copies wrapping and repeat settings', () => {
      const from = new Texture()
      __testOnly_setTextureRepeatWrapping(from)
      from.repeat.set(2, 3)

      const to = new Texture()
      copyTextureSettings(from, to)

      expect(to.wrapS).toBe(RepeatWrapping)
      expect(to.wrapT).toBe(RepeatWrapping)
      expect(to.repeat.x).toBe(2)
      expect(to.repeat.y).toBe(3)
    })
  })

  describe('textureToDefaultAssetId', () => {
    it('uses the image src as the default asset id', () => {
      const texture = new Texture()
      texture.image = {src: 'https://example.com/assets/texture.png'}

      expect(textureToDefaultAssetId(texture)).toBe(
        'https://example.com/assets/texture.png',
      )
    })

    it('preserves relative image srcs', () => {
      const texture = new Texture()
      texture.image = {src: './textures/noise.jpg'}

      expect(textureToDefaultAssetId(texture)).toBe('./textures/noise.jpg')
    })

    it('returns an empty string when no src is available', () => {
      const texture = new Texture()
      expect(textureToDefaultAssetId(texture)).toBe('')
    })
  })

  describe('createTextureSlotApplier', () => {
    const originalLoad = TextureLoader.prototype.load

    afterEach(() => {
      TextureLoader.prototype.load = originalLoad
    })

    it('preserves an existing non-Backstage texture on initial empty sync', () => {
      const owner = {}
      const procedural = new Texture()
      let current: Texture | null = procedural
      let assignCount = 0

      const applyTexture = createTextureSlotApplier(() => 'unused')

      applyTexture(
        owner,
        'map',
        {type: 'image', id: undefined},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(current).toBe(procedural)
      expect(assignCount).toBe(0)

      applyTexture(
        owner,
        'map',
        {type: 'image', id: undefined},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(current).toBe(procedural)
      expect(assignCount).toBe(0)
    })

    it('clears the slot when a Backstage asset is removed', () => {
      const owner = {}
      let current: Texture | null = new Texture()
      let assignCount = 0

      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load

      const applyTexture = createTextureSlotApplier(() => '/texture.png')

      // First sync with an existing map only records the default id.
      applyTexture(
        owner,
        'map',
        {type: 'image', id: 'texture.png'},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(current).not.toBeNull()
      expect(assignCount).toBe(0)

      applyTexture(
        owner,
        'map',
        {type: 'image', id: undefined},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(current).toBeNull()
      expect(assignCount).toBe(1)

      applyTexture(
        owner,
        'map',
        {type: 'image', id: undefined},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(assignCount).toBe(1)
    })

    it('loads when a Backstage asset is assigned after the slot was empty', () => {
      const owner = {}
      let current: Texture | null = null
      let assignCount = 0
      let loadCount = 0

      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        loadCount += 1
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load

      const applyTexture = createTextureSlotApplier(() => '/texture.png')

      applyTexture(
        owner,
        'map',
        {type: 'image', id: 'texture.png'},
        () => current,
        (texture) => {
          assignCount += 1
          current = texture
        },
      )

      expect(loadCount).toBe(1)
      expect(assignCount).toBe(1)
      expect(current).not.toBeNull()
    })

    it('preserves an existing texture on first sync with a default asset id', () => {
      const owner = {}
      const existing = new Texture()
      let current: Texture | null = existing
      let loadCount = 0

      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        loadCount += 1
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load

      const applyTexture = createTextureSlotApplier(() => '/noise.jpg')
      const asset = {type: 'image' as const, id: 'noise.jpg'}

      applyTexture(
        owner,
        'uDiffuseMap',
        asset,
        () => current,
        (texture) => {
          current = texture
        },
      )

      expect(loadCount).toBe(0)
      expect(current).toBe(existing)

      // Unrelated prop edits re-deliver the same image id — still no reload.
      applyTexture(
        owner,
        'uDiffuseMap',
        asset,
        () => current,
        (texture) => {
          current = texture
        },
      )

      expect(loadCount).toBe(0)
      expect(current).toBe(existing)
    })

    it('does not retry when getAssetUrl returns undefined', () => {
      const owner = {}
      let current: Texture | null = null
      let loadCount = 0

      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        loadCount += 1
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load

      const applyTexture = createTextureSlotApplier(() => undefined)
      const asset = {type: 'image' as const, id: 'missing.png'}

      applyTexture(
        owner,
        'map',
        asset,
        () => current,
        (texture) => {
          current = texture
        },
      )
      applyTexture(
        owner,
        'map',
        asset,
        () => current,
        (texture) => {
          current = texture
        },
      )

      expect(loadCount).toBe(0)
      expect(current).toBeNull()
    })

    it('copies settings from the existing texture when loading a new one', () => {
      const owner = {}
      const existing = new Texture()
      __testOnly_setTextureRepeatWrapping(existing)
      existing.repeat.set(4, 5)

      let current: Texture | null = existing
      let assigned: Texture | null = null
      let loadCount = 0

      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        loadCount += 1
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load

      const applyTexture = createTextureSlotApplier((asset) => `/${asset.id}`)

      // Establish a prior Backstage assignment so the next id is a real change.
      applyTexture(
        owner,
        'map',
        {type: 'image', id: 'first.png'},
        () => current,
        (texture) => {
          current = texture
        },
      )
      expect(loadCount).toBe(0)
      expect(current).toBe(existing)

      applyTexture(
        owner,
        'map',
        {type: 'image', id: 'texture.png'},
        () => current,
        (texture) => {
          assigned = texture
          current = texture
        },
      )

      expect(loadCount).toBe(1)
      expect(assigned).not.toBeNull()
      expect(assigned!.wrapS).toBe(RepeatWrapping)
      expect(assigned!.wrapT).toBe(RepeatWrapping)
      expect(assigned!.repeat.x).toBe(4)
      expect(assigned!.repeat.y).toBe(5)

      applyTexture(
        owner,
        'map',
        {type: 'image', id: 'texture.png'},
        () => current,
        (texture) => {
          assigned = texture
          current = texture
        },
      )

      expect(loadCount).toBe(1)
    })

    function mockLoad() {
      TextureLoader.prototype.load = function load(
        _url: string,
        onLoad: (texture: Texture) => void,
      ) {
        onLoad(new Texture())
      } as typeof TextureLoader.prototype.load
    }

    function loadInto(
      key: string,
      hints: Parameters<ReturnType<typeof createTextureSlotApplier>>[6],
      initial: Texture | null = null,
    ) {
      mockLoad()
      let current: Texture | null = initial
      createTextureSlotApplier(() => '/x.png')(
        {},
        key,
        {type: 'image', id: 'x.png'},
        () => current,
        (texture) => {
          current = texture
        },
        undefined,
        hints,
      )
      return current as Texture | null
    }

    it.each([
      'map',
      'emissiveMap',
      'sheenColorMap',
      'specularColorMap',
      'matcap',
    ])('loads %s into an empty slot as sRGB', (key) => {
      const texture = loadInto(key, {materialKey: key})
      expect(texture!.colorSpace).toBe(SRGBColorSpace)
    })

    it('leaves data maps in their default colour space', () => {
      const texture = loadInto('roughnessMap', {materialKey: 'roughnessMap'})
      expect(texture!.colorSpace).toBe(NoColorSpace)
      const gradient = loadInto('gradientMap', {materialKey: 'gradientMap'})
      expect(gradient!.colorSpace).toBe(NoColorSpace)
    })

    it('loads envMap as sRGB equirectangular', () => {
      const texture = loadInto('envMap', {materialKey: 'envMap'})
      expect(texture!.colorSpace).toBe(SRGBColorSpace)
      expect(texture!.mapping).toBe(EquirectangularReflectionMapping)
    })

    it('takes flipY, wrap and channel from a sibling texture', () => {
      const sibling = new Texture()
      sibling.flipY = false
      sibling.wrapS = RepeatWrapping
      sibling.wrapT = MirroredRepeatWrapping
      sibling.channel = 1
      const texture = loadInto('map', {
        materialKey: 'map',
        getSibling: () => sibling,
      })
      expect(texture!.flipY).toBe(false)
      expect(texture!.wrapS).toBe(RepeatWrapping)
      expect(texture!.wrapT).toBe(MirroredRepeatWrapping)
      expect(texture!.channel).toBe(1)
    })

    it('leaves a uniform texture alone when there is nothing to copy', () => {
      const texture = loadInto('uNoise', undefined)
      expect(texture!.colorSpace).toBe(NoColorSpace)
      expect(texture!.flipY).toBe(true)
    })

    it('restores the original texture instead of null on a TSL texture node', () => {
      mockLoad()
      const original = new Texture()
      let current: Texture | null = original
      const sets: Array<Texture | null> = []
      const applyTexture = createTextureSlotApplier(() => '/x.png')
      const owner = {}
      const apply = (id: string | undefined) =>
        applyTexture(
          owner,
          'uMap',
          {type: 'image', id},
          () => current,
          (texture) => {
            sets.push(texture)
            current = texture
          },
          undefined,
          {isTextureNode: true},
        )

      // The first sync keeps the existing texture.
      apply(undefined)
      apply('x.png')
      expect(current).not.toBe(original)
      apply(undefined)
      expect(current).toBe(original)
      expect(sets).not.toContain(null)
    })
  })

  describe('copyTextureSettings extras', () => {
    it('copies channel and mapping', () => {
      const from = new Texture()
      from.channel = 2
      from.mapping = EquirectangularReflectionMapping
      const to = new Texture()
      copyTextureSettings(from, to)
      expect(to.channel).toBe(2)
      expect(to.mapping).toBe(EquirectangularReflectionMapping)
    })
  })
})
