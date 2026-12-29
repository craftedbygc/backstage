/** Draws a flower whose petals let the light through, on a 2D canvas. */

type Color = {r: number; g: number; b: number; a: number}

export type FlowerValues = {
  form: 'round' | 'pointed' | 'ruffled'
  petals: number
  length: number
  width: number
  open: number
  curl: number
  layers: number
  turn: number
  veins: number
  petal: Color
  heart: Color
}

/** Successive petals are this far apart in most real flowers. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

const mix = (a: Color, b: Color, t: number, alpha: number) => {
  const part = (key: 'r' | 'g' | 'b') =>
    Math.round((a[key] + (b[key] - a[key]) * t) * 255)
  return `rgba(${part('r')}, ${part('g')}, ${part('b')}, ${alpha})`
}

/** The outline of a petal that points up from (0, 0) and is 1 long. */
function outline(form: FlowerValues['form'], width: number, curl: number) {
  const path = new Path2D()
  const w = width / 2
  path.moveTo(0, 0)
  if (form === 'round') {
    path.bezierCurveTo(-w * 0.5, -0.3, -w * 1.5, -0.98, curl, -1)
    path.bezierCurveTo(w * 1.5, -0.98, w * 0.5, -0.3, 0, 0)
  } else if (form === 'pointed') {
    path.bezierCurveTo(-w * 0.9, -0.18, -w * 1.25, -0.62, curl, -1.12)
    path.bezierCurveTo(w * 1.25, -0.62, w * 0.9, -0.18, 0, 0)
  } else {
    path.bezierCurveTo(-w * 0.4, -0.3, -w * 1.2, -0.62, -w * 1.05, -0.84)
    const waves = 5
    for (let i = 0; i < waves; i++) {
      const at = (j: number) => {
        const t = j / waves
        return [
          -w * 1.05 + 2.1 * w * t + curl * Math.sin(t * Math.PI),
          -0.84 - 0.13 * Math.sin(t * Math.PI),
        ] as const
      }
      const [x0, y0] = at(i)
      const [x1, y1] = at(i + 1)
      path.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 0.12, x1, y1)
    }
    path.bezierCurveTo(w * 1.2, -0.62, w * 0.4, -0.3, 0, 0)
  }
  return path
}

export function drawFlower(
  ctx: CanvasRenderingContext2D,
  v: FlowerValues,
  {x, y, radius, time}: {x: number; y: number; radius: number; time: number},
) {
  const count = Math.round(v.petals)
  // Many wide petals on top of each other would add up to white.
  const light = Math.min(1, Math.sqrt(24 / (count * v.width)))
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((v.turn * Math.PI) / 180)
  ctx.globalCompositeOperation = 'screen'
  ctx.lineCap = 'round'

  const petal = outline(v.form, v.width, v.curl)
  for (let i = 0; i < count; i++) {
    // From the outermost petal, which is the first to open, to the heart.
    const inward = count > 1 ? i / (count - 1) : 0
    const opening = Math.min(Math.max(v.open * 1.6 - inward * 0.6, 0), 1)
    const eased = 1 - (1 - opening) ** 3
    const size =
      radius *
      v.length *
      (1 - inward * v.layers) *
      (0.12 + 0.88 * eased) *
      (1 + 0.018 * Math.sin(time * 1.1 + i * 0.7))
    if (size <= 0) continue

    ctx.save()
    ctx.rotate(
      i * GOLDEN_ANGLE + (1 - eased) * 1.2 + 0.02 * Math.sin(time * 0.8 + i),
    )
    // A closed petal is seen from its side.
    ctx.scale(size * (0.25 + 0.75 * eased), size)

    const fill = ctx.createLinearGradient(0, 0, 0, -1.05)
    fill.addColorStop(
      0,
      mix(v.heart, v.petal, inward * 0.2, 0.5 * light * v.heart.a),
    )
    fill.addColorStop(0.34, mix(v.heart, v.petal, 0.8, 0.2 * light * v.petal.a))
    fill.addColorStop(1, mix(v.petal, v.petal, 0, 0.34 * light * v.petal.a))
    ctx.fillStyle = fill
    ctx.fill(petal)

    ctx.lineWidth = 0.9 / size
    ctx.strokeStyle = mix(v.petal, v.petal, 0, 0.55 * v.petal.a)
    ctx.stroke(petal)

    if (v.veins > 0) {
      ctx.clip(petal)
      ctx.strokeStyle = mix(v.petal, v.heart, 0.35, 0.3 * v.veins)
      ctx.beginPath()
      for (let j = -3; j <= 3; j++) {
        const spread = (j / 3) * v.width * 0.52
        ctx.moveTo(0, -0.06)
        ctx.quadraticCurveTo(spread * 0.5, -0.45, spread + v.curl * 0.8, -1)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  const stamens = 46
  const heart = radius * 0.16 * (0.35 + 0.65 * v.open)
  for (let i = 0; i < stamens; i++) {
    const angle = i * GOLDEN_ANGLE
    const distance = heart * Math.sqrt(i / stamens)
    ctx.fillStyle = mix(v.heart, {r: 1, g: 1, b: 1, a: 1}, i / stamens, 0.95)
    ctx.beginPath()
    ctx.arc(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance,
      radius * (0.004 + 0.005 * (i / stamens)),
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
  ctx.restore()
}
