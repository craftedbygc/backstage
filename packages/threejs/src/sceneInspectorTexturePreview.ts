import {
  Color,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  UnsignedByteType,
  Vector3,
  WebGLRenderTarget,
} from 'three'
import type {Texture} from 'three'
import {getTextureSize, isCubeLike, isVolumeLike} from './textureInspection'
import type {ThreejsRenderer} from './types'

// Draws a texture (one mip level) into a small render target with the
// app's own renderer and reads it back, so the preview goes through the same
// GPU path on WebGLRenderer and WebGPURenderer. The user's texture and the
// renderer's state are left as they were.

/** Biggest preview side in pixels. */
export const MAX_PREVIEW_SIZE = 1024

type Loose = Record<string, any>

export type PreviewChannel = 'rgb' | 'r' | 'g' | 'b' | 'a'

export type PreviewAvailability = {ok: true} | {ok: false; message: string}

export function getPreviewAvailability(texture: unknown): PreviewAvailability {
  const t = texture as Loose
  if (isCubeLike(t)) return {ok: false, message: 'No preview for cube textures'}
  if (isVolumeLike(t)) {
    return {ok: false, message: 'No preview for 3D and array textures'}
  }
  if (t.isDepthTexture === true) {
    return {ok: false, message: 'No preview for depth textures'}
  }
  const {width, height} = getTextureSize(t)
  if (!width || !height) return {ok: false, message: 'No image to preview yet'}
  return {ok: true}
}

/** The mip levels worth showing: `min` (the first that fits) to `max`. */
export function getPreviewLevels(texture: unknown): {min: number; max: number} {
  const t = texture as Loose
  const {width, height} = getTextureSize(t)
  const longest = Math.max(width, height, 1)
  const explicit = Array.isArray(t.mipmaps) ? t.mipmaps.length : 0
  const hasChain =
    explicit > 1 ||
    (t.generateMipmaps === true &&
      t.minFilter !== 1003 && // NearestFilter
      t.minFilter !== 1006) // LinearFilter
  const max = !hasChain
    ? 0
    : explicit > 1
      ? explicit - 1
      : Math.floor(Math.log2(longest))
  const min = Math.min(
    max,
    Math.max(0, Math.ceil(Math.log2(longest / MAX_PREVIEW_SIZE))),
  )
  return {min, max}
}

export function levelSize(
  texture: unknown,
  level: number,
): {width: number; height: number} {
  const {width, height} = getTextureSize(texture)
  return {
    width: Math.min(MAX_PREVIEW_SIZE, Math.max(1, width >> level)),
    height: Math.min(MAX_PREVIEW_SIZE, Math.max(1, height >> level)),
  }
}

// ---------------------------------------------------------------------------
// Pixels
// ---------------------------------------------------------------------------

export type PreviewPixels = {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Copies rows out of a padded readback (WebGPU pads rows to 256 bytes). */
export function unpadRows(
  source: ArrayLike<number>,
  width: number,
  height: number,
  rowStrideValues: number,
): Uint8ClampedArray {
  const rowValues = width * 4
  const out = new Uint8ClampedArray(rowValues * height)
  for (let y = 0; y < height; y++) {
    const from = y * rowStrideValues
    for (let i = 0; i < rowValues; i++)
      out[y * rowValues + i] = source[from + i]
  }
  return out
}

export function flipRows(
  data: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const row = width * 4
  const tmp = new Uint8ClampedArray(row)
  for (let y = 0; y < height >> 1; y++) {
    const a = y * row
    const b = (height - 1 - y) * row
    tmp.set(data.subarray(a, a + row))
    data.copyWithin(a, b, b + row)
    data.set(tmp, b)
  }
}

const CHECK_A = 0x66
const CHECK_B = 0x99
const CHECK_SIZE = 8

/** Turns RGBA readback into the pixels shown for `channel`. */
export function applyChannel(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  channel: PreviewChannel,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(source.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (channel === 'rgb') {
        const a = source[i + 3] / 255
        const check =
          ((x / CHECK_SIZE) | 0) % 2 === ((y / CHECK_SIZE) | 0) % 2
            ? CHECK_A
            : CHECK_B
        out[i] = source[i] * a + check * (1 - a)
        out[i + 1] = source[i + 1] * a + check * (1 - a)
        out[i + 2] = source[i + 2] * a + check * (1 - a)
      } else {
        const v =
          source[
            i +
              (channel === 'r'
                ? 0
                : channel === 'g'
                  ? 1
                  : channel === 'b'
                    ? 2
                    : 3)
          ]
        out[i] = v
        out[i + 1] = v
        out[i + 2] = v
      }
      out[i + 3] = 255
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Capture
// ---------------------------------------------------------------------------

/**
 * UVs for a quad that shows the whole texture whatever its repeat, offset,
 * rotation and centre are: the inverse of the texture's UV transform, so the
 * transform three applies in the shader cancels out.
 */
function undoTextureTransform(geometry: PlaneGeometry, texture: Texture) {
  const t = texture as Loose
  const matrix = new Matrix3()
  if (t.matrixAutoUpdate === false) {
    matrix.copy(t.matrix)
  } else {
    matrix.setUvTransform(
      t.offset.x,
      t.offset.y,
      t.repeat.x,
      t.repeat.y,
      t.rotation,
      t.center.x,
      t.center.y,
    )
  }
  const inverse = matrix.clone().invert()
  const uv = geometry.getAttribute('uv')
  const point = new Vector3()
  for (let i = 0; i < uv.count; i++) {
    point.set(uv.getX(i), uv.getY(i), 1).applyMatrix3(inverse)
    uv.setXY(i, point.x, point.y)
  }
  uv.needsUpdate = true
  // Textures can read uv1–uv3 (`texture.channel`).
  for (const name of ['uv1', 'uv2', 'uv3']) geometry.setAttribute(name, uv)
}

/** Everything `captureTextureLevel` touches on the renderer, put back. */
function saveRendererState(renderer: Loose) {
  const clearColor = new Color()
  renderer.getClearColor?.(clearColor)
  const saved = {
    target: renderer.getRenderTarget?.() ?? null,
    face: renderer.getActiveCubeFace?.() ?? 0,
    level: renderer.getActiveMipmapLevel?.() ?? 0,
    clearColor,
    clearAlpha: renderer.getClearAlpha?.() ?? 1,
    autoClear: renderer.autoClear,
    toneMapping: renderer.toneMapping,
    scissorTest: renderer.getScissorTest?.(),
    xr: renderer.xr?.enabled,
  }
  return () => {
    renderer.setRenderTarget(saved.target, saved.face, saved.level)
    renderer.setClearColor?.(saved.clearColor, saved.clearAlpha)
    renderer.autoClear = saved.autoClear
    renderer.toneMapping = saved.toneMapping
    if (saved.scissorTest !== undefined)
      renderer.setScissorTest?.(saved.scissorTest)
    if (renderer.xr && saved.xr !== undefined) renderer.xr.enabled = saved.xr
  }
}

/**
 * Renders `texture` at mip `level` and reads it back as top-down RGBA bytes.
 * Rendering at 1/2^n size makes the GPU sample mip n. Colours come back in
 * the texture's own space (sRGB looks right, data textures stay raw).
 * Throws when the renderer can't do it; callers show a message.
 */
export async function captureTextureLevel(
  renderer: ThreejsRenderer,
  texture: Texture,
  level: number,
): Promise<PreviewPixels> {
  const r = renderer as unknown as Loose
  const {width, height} = levelSize(texture, level)

  const target = new WebGLRenderTarget(width, height, {
    type: UnsignedByteType,
    format: RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  })
  target.texture.colorSpace = texture.colorSpace

  const geometry = new PlaneGeometry(2, 2)
  undoTextureTransform(geometry, texture)
  const material = new MeshBasicMaterial({
    map: texture,
    toneMapped: false,
    fog: false,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: NoBlending,
  })
  const quad = new Mesh(geometry, material)
  quad.frustumCulled = false
  const scene = new Scene()
  scene.add(quad)
  const camera = new OrthographicCamera(-1, 1, 1, -1, -1, 1)

  const restore = saveRendererState(r)
  try {
    r.setRenderTarget(target)
    r.setClearColor(0x000000, 0)
    r.autoClear = true
    r.toneMapping = 0 // NoToneMapping
    r.setScissorTest?.(false)
    if (r.xr) r.xr.enabled = false
    r.render(scene, camera)
  } finally {
    restore()
  }

  try {
    if (r.isWebGLRenderer === true) {
      const bytes = new Uint8Array(width * height * 4)
      r.readRenderTargetPixels(target, 0, 0, width, height, bytes)
      const data = new Uint8ClampedArray(bytes.buffer)
      flipRows(data, width, height) // GL reads bottom-up
      return {width, height, data}
    }
    const raw = (await r.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      width,
      height,
    )) as ArrayLike<number> & {BYTES_PER_ELEMENT: number}
    // WebGPU pads each row to a multiple of 256 bytes.
    const rowBytes = Math.ceil((width * 4) / 256) * 256
    const data = unpadRows(raw, width, height, rowBytes / raw.BYTES_PER_ELEMENT)
    return {width, height, data}
  } finally {
    target.dispose()
    geometry.dispose()
    material.dispose()
  }
}
