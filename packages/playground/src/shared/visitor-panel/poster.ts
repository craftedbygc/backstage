import type {types} from '@unseenco/backstage'

type Rgba = ReturnType<typeof types.rgba>['valueType']

export type PosterValues = {
  title: string
  shape: 'portrait' | 'square' | 'landscape'
  paper: Rgba
  ink: Rgba
  ridges: {
    lines: number
    height: number
    detail: number
    wander: number
    weight: number
  }
  sun: {isOut: boolean; size: number; rise: number; color: Rgba}
  type: {font: string; size: number}
}

/** Width and height of each shape, in units of the poster's drawing. */
export const shapes = {
  portrait: [700, 990],
  square: [860, 860],
  landscape: [1100, 780],
} as const

export const typefaces: Record<string, string> = {
  grotesk: "500 100px Geist, 'Helvetica Neue', sans-serif",
  serif: "400 100px 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  mono: "500 100px 'Geist Mono', ui-monospace, monospace",
}

const css = ({r, g, b, a}: Rgba) =>
  `rgb(${[r, g, b].map((part) => Math.round(part * 255)).join(' ')} / ${a})`

/** Draws the poster at 0, 0, in the units of {@link shapes}. */
export function drawPoster(ctx: CanvasRenderingContext2D, v: PosterValues) {
  const [width, height] = shapes[v.shape]
  const margin = 56
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  ctx.fillStyle = css(v.paper)
  ctx.fillRect(0, 0, width, height)

  // The far ridge. The land takes what's under it, down to the title.
  const horizon = height * 0.42
  const shore = height - margin - 150

  const {sun, ridges} = v
  if (sun.isOut) {
    ctx.fillStyle = css(sun.color)
    ctx.beginPath()
    const y = horizon + 90 - sun.rise * (horizon - margin - 40)
    ctx.arc(width * 0.62, y, sun.size, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.lineWidth = ridges.weight
  ctx.lineJoin = 'round'
  ctx.strokeStyle = css(v.ink)
  ctx.fillStyle = css({...v.paper, a: 1})
  const count = Math.round(ridges.lines)
  for (let i = 0; i < count; i++) {
    const depth = count === 1 ? 1 : i / (count - 1)
    // Closer together towards the horizon.
    const base = horizon + (shore - horizon) * depth ** 1.35
    const line = new Path2D()
    for (let x = 0; x <= width; x += 4) {
      const across = x / width
      // Flat at both sides, so the land sits in the middle of the paper.
      const lift = Math.sin(Math.PI * across) ** 2.2
      const n = ridge(
        across * ridges.detail + ridges.wander,
        depth * 3.4 + ridges.wander * 0.35,
      )
      const y = base - n * lift * ridges.height * (0.55 + 0.45 * depth)
      line.lineTo(x, y)
    }
    const land = new Path2D(line)
    land.lineTo(width, height)
    land.lineTo(0, height)
    ctx.fill(land)
    ctx.stroke(line)
  }

  ctx.fillStyle = css(v.ink)
  ctx.font = typefaces[v.type.font]
  ctx.textBaseline = 'alphabetic'
  // Newer than TypeScript's own types.
  Object.assign(ctx, {letterSpacing: v.type.font === 'mono' ? '-6px' : '-4px'})
  const fit = (width - margin * 2) / Math.max(1, ctx.measureText(v.title).width)
  const scale = Math.min(fit, 1.5) * v.type.size
  ctx.translate(margin - 4 * scale, height - margin)
  ctx.scale(scale, scale)
  ctx.fillText(v.title, 0, 0)
  ctx.restore()
}

/** Two octaves of smooth noise, sharpened into ridges. From 0 to about 1.3. */
function ridge(x: number, y: number) {
  const n = noise(x, y) * 0.75 + noise(x * 2.7 + 9, y * 1.7) * 0.25
  return Math.max(0, n * 1.9 - 0.45)
}

function noise(x: number, y: number) {
  const [left, top] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [x - left, y - top].map((t) => t * t * (3 - 2 * t))
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  return mix(
    mix(hash(left, top), hash(left + 1, top), u),
    mix(hash(left, top + 1), hash(left + 1, top + 1), u),
    v,
  )
}

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
