/**
 * Draws the environment maps in `src/public/hdr`, so that none has to be
 * downloaded: `node -r esbuild-register packages/playground/devEnv/makeHdrFiles.ts`
 */
import fs from 'fs'
import path from 'path'

type Vec = [number, number, number]
type Sky = (direction: Vec) => Vec

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scale = (a: Vec, n: number): Vec => [a[0] * n, a[1] * n, a[2] * n]
const unit = (a: Vec) => scale(a, 1 / Math.hypot(...a))
const mix = (a: Vec, b: Vec, t: number) =>
  a.map((n, i) => n + (b[i] - n) * t) as Vec
/** `#rrggbb` as linear light. */
const light = (hex: string, power = 1) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return power * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  }) as Vec

/** A dark room with softboxes that face the middle. */
function studio(
  room: string,
  panels: Array<{
    at: Vec
    size: [number, number]
    color: string
    power: number
  }>,
): Sky {
  const walls = light(room)
  const boxes = panels.map(({at, size, color, power}) => {
    const normal = unit(at)
    const right = unit(
      cross(Math.abs(normal[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0], normal),
    )
    const up = cross(normal, right)
    return {at, size, normal, right, up, color: light(color, power)}
  })
  return (direction) => {
    for (const {at, size, normal, right, up, color} of boxes) {
      const facing = dot(direction, normal)
      if (facing <= 0) continue
      const hit = scale(direction, Math.hypot(...at) / facing)
      if (
        Math.abs(dot(hit, right)) < size[0] / 2 &&
        Math.abs(dot(hit, up)) < size[1] / 2
      ) {
        return color
      }
    }
    return walls
  }
}

/** Just after sunset, with the last of the sun on the horizon. */
function dusk(): Sky {
  const [ground, glow, haze, zenith] = [
    light('#120d12'),
    light('#ff7a35', 12),
    light('#d1559a', 5),
    light('#2443c4', 4),
  ]
  const sun = unit([-0.75, 0.07, 0.5])
  return (direction) => {
    if (direction[1] < 0) return ground
    const height = direction[1]
    const sky =
      height < 0.16
        ? mix(glow, haze, height / 0.16)
        : mix(haze, zenith, Math.min(1, (height - 0.16) / 0.5))
    return dot(direction, sun) > 0.996 ? light('#ffd9a0', 150) : sky
  }
}

const toRgbe = (color: Vec): number[] => {
  const max = Math.max(...color)
  if (max < 1e-32) return [0, 0, 0, 0]
  const exponent = Math.ceil(Math.log2(max) + 1e-9)
  const factor = 256 / 2 ** exponent
  return [...color.map((n) => Math.min(255, n * factor) | 0), exponent + 128]
}

/** One channel of a row: runs of 4 and more, the rest as it is. */
function encodeRow(bytes: number[]): number[] {
  const out: number[] = []
  let plain: number[] = []
  const flush = () => {
    for (; plain.length > 0; plain = plain.slice(128)) {
      out.push(Math.min(128, plain.length), ...plain.slice(0, 128))
    }
  }
  for (let i = 0; i < bytes.length;) {
    let run = 1
    while (run < 127 && bytes[i + run] === bytes[i]) run++
    if (run >= 4) {
      flush()
      out.push(128 + run, bytes[i])
    } else {
      plain.push(...bytes.slice(i, i + run))
    }
    i += run
  }
  flush()
  return out
}

/** Radiance `.hdr`, the top row first, laid out as three.js reads it. */
function encode(sky: Sky, width: number): Buffer {
  const height = width / 2
  const samples = 3
  const bytes: number[] = []
  for (let y = 0; y < height; y++) {
    const row: number[][] = []
    for (let x = 0; x < width; x++) {
      const sum: Vec = [0, 0, 0]
      for (let s = 0; s < samples * samples; s++) {
        const u = (x + ((s % samples) + 0.5) / samples) / width
        const v = (y + (Math.floor(s / samples) + 0.5) / samples) / height
        const latitude = (0.5 - v) * Math.PI
        const longitude = (u - 0.5) * 2 * Math.PI
        const color = sky([
          Math.cos(latitude) * Math.cos(longitude),
          Math.sin(latitude),
          Math.cos(latitude) * Math.sin(longitude),
        ])
        for (let c = 0; c < 3; c++) sum[c] += color[c] / samples ** 2
      }
      row.push(toRgbe(sum))
    }
    bytes.push(2, 2, width >> 8, width & 255)
    for (let c = 0; c < 4; c++) bytes.push(...encodeRow(row.map((p) => p[c])))
  }
  return Buffer.concat([
    Buffer.from(
      `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`,
    ),
    Buffer.from(bytes),
  ])
}

const dir = path.join(__dirname, '../src/public/hdr')
fs.mkdirSync(dir, {recursive: true})
const files = {
  'softboxes.hdr': studio('#1d0f1c', [
    {at: [-8, 5, 4], size: [2.4, 11], power: 5, color: '#ffe9d6'},
    {at: [9, 3, 1], size: [1.2, 12], power: 4, color: '#c99bff'},
    {at: [0, 10, 2], size: [10, 2], power: 2, color: '#ffffff'},
  ]),
  'dusk.hdr': dusk(),
}
for (const [name, sky] of Object.entries(files)) {
  const file = encode(sky, 512)
  fs.writeFileSync(path.join(dir, name), file)
  console.log(`${name}: ${Math.round(file.length / 1024)} KB`)
}
