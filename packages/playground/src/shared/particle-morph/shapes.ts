/** Points on each form, as `x, y, z` triples about one unit across. */
export const COUNT = 90_000

const TAU = Math.PI * 2

/** The same random numbers on every load. */
function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const fill = (
  at: (i: number, random: () => number) => [number, number, number],
) => {
  const random = createRandom(7)
  const points = new Float32Array(COUNT * 3)
  for (let i = 0; i < COUNT; i++) points.set(at(i, random), i * 3)
  return points
}

/** Evenly spread points with latitude bands left out, like a striped shell. */
const sphere = () =>
  fill((i, random) => {
    const y = 1 - (2 * (i + 0.5)) / COUNT
    const band = Math.round(y * 21) / 21
    const latitude = random() < 0.72 ? band : y
    const radius = Math.sqrt(Math.max(1 - latitude * latitude, 0))
    const angle = i * 2.399963
    return [Math.cos(angle) * radius, latitude, Math.sin(angle) * radius]
  })

const knot = () =>
  fill((_, random) => {
    const t = random() * TAU
    const [p, q] = [2, 3]
    const at = (u: number) => {
      const r = 0.66 + 0.27 * Math.cos(q * u)
      return [r * Math.cos(p * u), r * Math.sin(p * u), 0.42 * Math.sin(q * u)]
    }
    const center = at(t)
    // Flat ribbon around the curve: mostly edge, a little fill.
    const v = random() < 0.6 ? Math.sign(random() - 0.5) : random() * 2 - 1
    const twist = t * 4
    const width = 0.15 * v
    const depth = 0.018 * (random() - 0.5)
    const [cos, sin] = [Math.cos(p * t), Math.sin(p * t)]
    return [
      center[0] + cos * Math.cos(twist) * width + depth,
      center[1] + sin * Math.cos(twist) * width + depth,
      center[2] + Math.sin(twist) * width,
    ]
  })

/** A sheet of rows, seen from low down. The shader makes it roll. */
const field = () =>
  fill((i, random) => {
    const rows = 110
    const row = i % rows
    const x = (random() * 2 - 1) * 2.7
    const z = (row / (rows - 1)) * 2 - 1
    const y =
      Math.sin(x * 2.1 + z * 1.4) * 0.17 +
      Math.sin(x * 4.7 - z * 3.1) * 0.06 +
      Math.exp(-(x * x + z * z) * 3) * 0.55
    return [x, y - 0.18, z * 1.5]
  })

/** Text, sampled from a 2D canvas. */
export function word(text: string): Float32Array {
  const canvas = document.createElement('canvas')
  const [width, height] = [1400, 420]
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', {willReadFrequently: true})!
  const setFont = (size: number) => {
    context.font = `800 ${size}px Geist, system-ui, sans-serif`
    // Not in TypeScript's DOM types yet.
    Object.assign(context, {letterSpacing: `${-size * 0.05}px`})
  }
  setFont(300)
  const measured = context.measureText(text || ' ').width
  setFont(300 * Math.min(1.2, (width * 0.94) / measured))
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#fff'
  context.fillText(text, width / 2, height / 2)
  const {data} = context.getImageData(0, 0, width, height)

  const inside: number[] = []
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 128) inside.push(x, y)
    }
  }
  if (inside.length === 0) return sphere()
  return fill((_, random) => {
    const pick = Math.floor((random() * inside.length) / 2) * 2
    return [
      ((inside[pick] + random() * 2) / width - 0.5) * 3.7,
      -((inside[pick + 1] + random() * 2) / height - 0.5) * 3.7 * 0.3,
      (random() - 0.5) * 0.12,
    ]
  })
}

export const forms = {sphere, knot, field}
