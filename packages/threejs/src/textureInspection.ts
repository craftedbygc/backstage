import type {Object3D, Scene} from 'three'
import {isHelperObject} from './debugObjects'

// Pure readers for the scene inspector's texture view. Duck-typed (`is*`
// flags, numeric three constants) so they work for WebGL and WebGPU/TSL.

type Loose = Record<string, unknown>

const asLoose = (value: unknown): Loose => value as Loose

// --- three constants, spelled out so this stays free of version differences --
const ALPHA = 1021
const RGBA = 1023
const LUMINANCE = 1024
const LUMINANCE_ALPHA = 1025
const DEPTH = 1026
const DEPTH_STENCIL = 1027
const RED = 1028
const RED_INTEGER = 1029
const RG = 1030
const RG_INTEGER = 1031
const RGB_INTEGER = 1032
const RGBA_INTEGER = 1033

const UNSIGNED_BYTE = 1009
const BYTE = 1010
const SHORT = 1011
const UNSIGNED_SHORT = 1012
const INT = 1013
const UNSIGNED_INT = 1014
const FLOAT = 1015
const HALF_FLOAT = 1016
const UNSIGNED_SHORT_4444 = 1017
const UNSIGNED_SHORT_5551 = 1018
const UNSIGNED_INT_248 = 1020
const UNSIGNED_INT_5999 = 35902
const UNSIGNED_INT_101111_REV = 35899

const LINEAR_MIPMAP_NEAREST = 1007
const NEAREST_MIPMAP_NEAREST = 1004
const NEAREST_MIPMAP_LINEAR = 1005
const LINEAR_MIPMAP_LINEAR = 1008

const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

// ---------------------------------------------------------------------------
// Size and memory
// ---------------------------------------------------------------------------

export type TextureSize = {width: number; height: number; depth: number}

export function isCubeLike(texture: unknown): boolean {
  const t = asLoose(texture)
  return t.isCubeTexture === true || t.isCompressedCubeTexture === true
}

export function isVolumeLike(texture: unknown): boolean {
  const t = asLoose(texture)
  return (
    t.isData3DTexture === true ||
    t.isDataArrayTexture === true ||
    t.isCompressedArrayTexture === true
  )
}

/** Base level size; `depth` is the layer count (6 for cube maps). */
export function getTextureSize(texture: unknown): TextureSize {
  const t = asLoose(texture)
  let image = t.image as Loose | Loose[] | null | undefined
  if (Array.isArray(image)) image = image[0]
  const mipmap = (t.mipmaps as Loose[] | undefined)?.[0]
  const source = (image ?? mipmap ?? {}) as Loose
  const width = num(source.width) || num(source.videoWidth)
  const height = num(source.height) || num(source.videoHeight)
  const depth = isCubeLike(t) ? 6 : Math.max(1, num(source.depth))
  return {width, height, depth}
}

/** Channels the GPU stores per texel for a three `format`. */
function channelCount(format: number): number {
  switch (format) {
    case ALPHA:
    case LUMINANCE:
    case RED:
    case RED_INTEGER:
      return 1
    case LUMINANCE_ALPHA:
    case RG:
    case RG_INTEGER:
      return 2
    case DEPTH:
    case DEPTH_STENCIL:
      return 1
    default:
      // RGB is padded to four on every modern backend.
      return 4
  }
}

function bytesPerChannel(type: number): number {
  switch (type) {
    case UNSIGNED_BYTE:
    case BYTE:
      return 1
    case SHORT:
    case UNSIGNED_SHORT:
    case HALF_FLOAT:
      return 2
    default:
      return 4
  }
}

export function bytesPerPixel(format: number, type: number): number {
  switch (type) {
    case UNSIGNED_SHORT_4444:
    case UNSIGNED_SHORT_5551:
      return 2
    case UNSIGNED_INT_248:
    case UNSIGNED_INT_5999:
    case UNSIGNED_INT_101111_REV:
      return 4
  }
  return channelCount(format) * bytesPerChannel(type)
}

function usesMipmaps(texture: Loose): boolean {
  const mipmaps = texture.mipmaps as unknown[] | undefined
  if (Array.isArray(mipmaps) && mipmaps.length > 1) return true
  return texture.generateMipmaps === true && hasMipmapFilter(texture)
}

function hasMipmapFilter(texture: Loose): boolean {
  const filter = num(texture.minFilter)
  return (
    filter === NEAREST_MIPMAP_NEAREST ||
    filter === NEAREST_MIPMAP_LINEAR ||
    filter === LINEAR_MIPMAP_NEAREST ||
    filter === LINEAR_MIPMAP_LINEAR
  )
}

/**
 * Estimated GPU memory in bytes: width × height × layers × bytes per texel,
 * plus a third again for mipmaps. Compressed textures sum their mip data.
 */
export function estimateTextureBytes(texture: unknown): number {
  const t = asLoose(texture)
  if (t.isCompressedTexture === true || t.isCompressedArrayTexture === true) {
    const mipmaps =
      (t.mipmaps as {data?: {byteLength?: number}}[] | undefined) ?? []
    const total = mipmaps.reduce(
      (sum, mip) => sum + num(mip?.data?.byteLength),
      0,
    )
    return total * (isCubeLike(t) ? 6 : 1)
  }
  const {width, height, depth} = getTextureSize(t)
  if (!width || !height) return 0
  const base =
    width *
    height *
    depth *
    bytesPerPixel(num(t.format) || RGBA, num(t.type) || UNSIGNED_BYTE)
  // Mip chains (all levels of a square-ish texture) add about a third.
  return Math.round(usesMipmaps(t) ? (base * 4) / 3 : base)
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

const CHANNEL_NAMES: Record<number, string> = {
  [ALPHA]: 'A',
  [RGBA]: 'RGBA',
  [LUMINANCE]: 'L',
  [LUMINANCE_ALPHA]: 'LA',
  [RED]: 'R',
  [RED_INTEGER]: 'R',
  [RG]: 'RG',
  [RG_INTEGER]: 'RG',
  [RGB_INTEGER]: 'RGB',
  [RGBA_INTEGER]: 'RGBA',
  [DEPTH]: 'Depth',
  [DEPTH_STENCIL]: 'Depth+stencil',
}

function compressedFamily(format: number): string {
  if (format >= 33776 && format <= 33779) return 'DXT/BC'
  if (format >= 35840 && format <= 35843) return 'PVRTC'
  if (format === 36196 || (format >= 37488 && format <= 37497)) return 'ETC'
  if (format >= 37808 && format <= 37847) return 'ASTC'
  if (format >= 36492 && format <= 36495) return 'BC6/7'
  if (format >= 36283 && format <= 36286) return 'RGTC'
  return 'compressed'
}

/** Short format/type label: `RGBA8`, `RGBA16F`, `R32F`, `ASTC`… */
export function describeTextureFormat(texture: unknown): string {
  const t = asLoose(texture)
  if (t.isCompressedTexture === true || t.isCompressedArrayTexture === true) {
    return compressedFamily(num(t.format))
  }
  const format = num(t.format) || RGBA
  const type = num(t.type) || UNSIGNED_BYTE
  if (format === DEPTH || format === DEPTH_STENCIL) {
    return format === DEPTH_STENCIL ? 'Depth+stencil' : 'Depth'
  }
  const channels = CHANNEL_NAMES[format] ?? 'RGB'
  const integer =
    format === RED_INTEGER ||
    format === RG_INTEGER ||
    format === RGB_INTEGER ||
    format === RGBA_INTEGER
  switch (type) {
    case UNSIGNED_BYTE:
      return `${channels}8${integer ? 'UI' : ''}`
    case BYTE:
      return `${channels}8${integer ? 'I' : 'S'}`
    case UNSIGNED_SHORT:
      return `${channels}16${integer ? 'UI' : ''}`
    case SHORT:
      return `${channels}16${integer ? 'I' : 'S'}`
    case UNSIGNED_INT:
      return `${channels}32${integer ? 'UI' : ''}`
    case INT:
      return `${channels}32${integer ? 'I' : 'S'}`
    case HALF_FLOAT:
      return `${channels}16F`
    case FLOAT:
      return `${channels}32F`
    case UNSIGNED_SHORT_4444:
      return 'RGBA4'
    case UNSIGNED_SHORT_5551:
      return 'RGB5A1'
    case UNSIGNED_INT_5999:
      return 'RGB9E5'
    case UNSIGNED_INT_101111_REV:
      return 'R11G11B10F'
    default:
      return channels
  }
}

export function formatTextureSize(size: TextureSize): string {
  if (!size.width || !size.height) return 'no image'
  const flat = `${size.width} × ${size.height}`
  return size.depth > 1 ? `${flat} × ${size.depth}` : flat
}

export function formatMegabytes(bytes: number): string {
  if (bytes >= 2 ** 20)
    return `${(bytes / 2 ** 20).toFixed(bytes >= 2 ** 24 ? 0 : 1)} MB`
  if (bytes >= 2 ** 10) return `${(bytes / 2 ** 10).toFixed(0)} KB`
  return `${bytes} B`
}

function fileNameOf(texture: Loose): string {
  const image = (
    Array.isArray(texture.image) ? texture.image[0] : texture.image
  ) as Loose | undefined
  const src = image?.currentSrc ?? image?.src
  if (typeof src !== 'string' || !src || src.startsWith('data:')) return ''
  try {
    const path = new URL(src, 'http://x').pathname
    return decodeURIComponent(path.split('/').pop() ?? '')
  } catch {
    return src.split('/').pop() ?? ''
  }
}

/** Texture name, else its image's file name, else `fallback` (the slot). */
export function textureDisplayName(
  texture: unknown,
  fallback = 'texture',
): string {
  const t = asLoose(texture)
  if (typeof t.name === 'string' && t.name) return t.name
  return fileNameOf(t) || fallback
}

// ---------------------------------------------------------------------------
// Finding the textures in a scene
// ---------------------------------------------------------------------------

export type TextureUse = {texture: Loose; label: string}

const SKIPPED_NODE_KEYS = new Set([
  'parents',
  'stackTrace',
  'uuid',
  'global',
  'version',
  'updateType',
  'updateBeforeType',
  'updateAfterType',
  'nodeType',
  'name',
  'id',
])
const MAX_NODE_DEPTH = 10
const MAX_NODES = 2000

/**
 * Textures held by a node graph: any node whose `value` is a texture
 * (`texture()`, `uniform(texture)`…), reached by following properties that
 * are themselves nodes. Bounded and cycle-safe; never calls into nodes.
 */
export function collectNodeTextures(root: unknown): Loose[] {
  const found = new Set<Loose>()
  const seen = new Set<unknown>()
  let budget = MAX_NODES

  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || depth > MAX_NODE_DEPTH) return
    if (seen.has(value) || budget-- <= 0) return
    seen.add(value)
    const node = value as Loose
    if (node.isNode !== true) return
    let keys: string[]
    try {
      keys = Object.keys(node)
    } catch {
      return
    }
    for (const key of keys) {
      if (SKIPPED_NODE_KEYS.has(key)) continue
      let child: unknown
      try {
        child = node[key]
      } catch {
        continue
      }
      if (!child || typeof child !== 'object') continue
      if (key === 'value' && (child as Loose).isTexture === true) {
        found.add(child as Loose)
      } else if (Array.isArray(child)) {
        for (const item of child) visit(item, depth + 1)
      } else {
        visit(child, depth + 1)
      }
    }
  }
  visit(root, 0)
  return [...found]
}

/** Every texture a material references, with the slot it sits in. */
export function collectMaterialTextures(material: unknown): TextureUse[] {
  const m = asLoose(material)
  const uses: TextureUse[] = []
  const seen = new Set<unknown>()
  const add = (texture: unknown, label: string) => {
    if (!texture || seen.has(texture)) return
    seen.add(texture)
    uses.push({texture: texture as Loose, label})
  }
  for (const key of Object.keys(m)) {
    const value = m[key]
    if (!value || typeof value !== 'object') continue
    if ((value as Loose).isTexture === true) add(value, key)
    else if ((value as Loose).isNode === true) {
      for (const texture of collectNodeTextures(value)) add(texture, key)
    }
  }
  const uniforms = m.uniforms as Record<string, {value?: unknown}> | undefined
  if (uniforms && typeof uniforms === 'object') {
    for (const [name, uniform] of Object.entries(uniforms)) {
      const value = uniform?.value
      if (value && (value as Loose).isTexture === true)
        add(value, `uniforms.${name}`)
    }
  }
  return uses
}

export type SceneTexture = {
  texture: Loose
  name: string
  size: TextureSize
  format: string
  colorSpace: string
  bytes: number
  /** Where it is used, e.g. `Crate · map`. */
  usedBy: string[]
}

const objectLabel = (object: Object3D): string =>
  object.name || object.type || 'Object'

/** Every texture used in `scene`, largest first, with a total. */
export function collectSceneTextures(scene: Scene | Object3D): {
  textures: SceneTexture[]
  totalBytes: number
} {
  const byTexture = new Map<Loose, string[]>()
  const use = (texture: unknown, where: string) => {
    if (!texture || (texture as Loose).isTexture !== true) return
    const list = byTexture.get(texture as Loose) ?? []
    if (!list.includes(where)) list.push(where)
    byTexture.set(texture as Loose, list)
  }

  const s = asLoose(scene)
  use(s.background, 'Scene background')
  use(s.environment, 'Scene environment')
  for (const key of ['background', 'environment'] as const) {
    const node = s[`${key}Node`]
    if (node && (node as Loose).isNode === true) {
      for (const texture of collectNodeTextures(node))
        use(texture, `Scene ${key}`)
    }
  }

  scene.traverse((object) => {
    if (isHelperObject(object)) return
    const o = asLoose(object)
    const materials = Array.isArray(o.material)
      ? o.material
      : o.material
        ? [o.material]
        : []
    for (const material of materials) {
      for (const {texture, label} of collectMaterialTextures(material)) {
        use(texture, `${objectLabel(object)} · ${label}`)
      }
    }
    if (o.isLight === true) {
      const shadow = o.shadow as
        {map?: {texture?: unknown; textures?: unknown[]}} | undefined
      const map = shadow?.map
      use(
        map?.texture ?? map?.textures?.[0],
        `${objectLabel(object)} · shadow map`,
      )
      use(o.map, `${objectLabel(object)} · map`)
    }
  })

  const textures = [...byTexture].map(([texture, usedBy]): SceneTexture => {
    const size = getTextureSize(texture)
    return {
      texture,
      name: textureDisplayName(
        texture,
        usedBy[0]?.split(' · ').pop() ?? 'texture',
      ),
      size,
      format: describeTextureFormat(texture),
      colorSpace:
        typeof texture.colorSpace === 'string' ? texture.colorSpace : '',
      bytes: estimateTextureBytes(texture),
      usedBy,
    }
  })
  textures.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
  return {textures, totalBytes: textures.reduce((sum, t) => sum + t.bytes, 0)}
}
