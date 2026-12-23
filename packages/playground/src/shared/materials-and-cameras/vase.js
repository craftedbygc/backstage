import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Mesh,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'

const AROUND = 256
const ALONG = 220

const smooth = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1)
  return t * t * (3 - 2 * t)
}

/** Radius of the wall at a height from 0 to 1. */
const designs = {
  base: (h) =>
    0.52 +
    0.42 * Math.sin(Math.PI * Math.pow(h, 0.8)) -
    0.26 * smooth(0.55, 0.92, h) +
    0.16 * smooth(0.88, 1, h),
  bulb: (h) =>
    0.4 +
    0.86 * Math.pow(Math.sin(Math.PI * Math.min(h * 1.25, 1)), 0.9) -
    0.16 * smooth(0.6, 0.85, h) +
    0.14 * smooth(0.9, 1, h),
  tulip: (h) =>
    0.34 + 0.2 * Math.sin(Math.PI * h * 0.9) + 0.72 * smooth(0.45, 1, h),
}

/** A point on the vase: up the outside, over the lip and down the inside. */
function pointOn(radiusAt, flutes, u, v) {
  const inside = v > 0.6
  const height = inside
    ? 1 - (0.92 * (v - 0.6)) / 0.4
    : smooth(0, 1, Math.max(v - 0.06, 0) / 0.54)
  const floor = Math.min(v / 0.06, 1)
  const angle = u * Math.PI * 2
  const ribs =
    1 + flutes * 0.055 * Math.cos(angle * 18) * smooth(0.04, 0.2, height)
  const close = inside ? 1 - smooth(0.96, 1, v) : 1
  const wall = radiusAt(height) * (inside ? 0.91 : ribs)
  const radius = wall * floor * close
  return [Math.cos(angle) * radius, height * 3, Math.sin(angle) * radius]
}

/** Positions and normals of one design, on the grid they all share. */
function buildSurface(radiusAt, flutes = 0) {
  const positions = new Float32Array((AROUND + 1) * (ALONG + 1) * 3)
  const normals = new Float32Array(positions.length)
  const e = 1e-3
  let i = 0
  for (let y = 0; y <= ALONG; y++) {
    // Never quite on the poles, where the surface has no direction.
    const v = Math.min(Math.max(y / ALONG, 0.002), 0.998)
    for (let x = 0; x <= AROUND; x++, i += 3) {
      const u = x / AROUND
      const p = pointOn(radiusAt, flutes, u, v)
      const a = pointOn(radiusAt, flutes, u + e, v)
      const b = pointOn(radiusAt, flutes, u, v + e)
      const [ax, ay, az] = a.map((n, k) => n - p[k])
      const [bx, by, bz] = b.map((n, k) => n - p[k])
      const normal = [by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax]
      const length = Math.hypot(...normal) || 1
      positions.set(p, i)
      normals.set(
        normal.map((n) => n / length),
        i,
      )
    }
  }
  return {
    position: new BufferAttribute(positions, 3),
    normal: new BufferAttribute(normals, 3),
  }
}

/** The base shape and three morph targets, which show up as `morphs`. */
export function createVase(material) {
  const geometry = new BufferGeometry()
  const base = buildSurface(designs.base)
  geometry.setAttribute('position', base.position)
  geometry.setAttribute('normal', base.normal)

  const uvs = []
  const indices = []
  for (let y = 0; y <= ALONG; y++) {
    for (let x = 0; x <= AROUND; x++) {
      uvs.push(x / AROUND, y / ALONG)
      if (y === ALONG || x === AROUND) continue
      const a = y * (AROUND + 1) + x
      const b = a + AROUND + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)

  geometry.morphAttributes = {position: [], normal: []}
  for (const [name, surface] of [
    ['Bulb', buildSurface(designs.bulb)],
    ['Tulip', buildSurface(designs.tulip)],
    ['Fluted', buildSurface(designs.base, 1)],
  ]) {
    surface.position.name = name
    geometry.morphAttributes.position.push(surface.position)
    geometry.morphAttributes.normal.push(surface.normal)
  }

  const vase = new Mesh(geometry, material)
  vase.name = 'Vase'
  vase.castShadow = vase.receiveShadow = true
  return vase
}

/** Glaze that tiles: brush strokes on a slant. */
export function createGlazeTexture() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  context.fillStyle = '#efe6d8'
  context.fillRect(0, 0, size, size)
  context.lineCap = 'butt'
  for (const [at, width, color] of [
    [0.25, 0.3, '#c8472b'],
    [0.62, 0.055, '#23233a'],
    [0.74, 0.03, '#23233a'],
  ]) {
    context.strokeStyle = color
    context.lineWidth = width * size * Math.SQRT1_2
    for (const tile of [-1, 0, 1]) {
      context.beginPath()
      context.moveTo((at + tile - 1) * size, -size)
      context.lineTo((at + tile + 2) * size, size * 2)
      context.stroke()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.name = 'Glaze'
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(3, 2)
  texture.anisotropy = 8
  return texture
}
