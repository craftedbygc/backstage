import {
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  RingGeometry,
  Shape,
  SRGBColorSpace,
  Vector2,
} from 'three'
import type {BufferGeometry} from 'three'
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Point = [radius: number, z: number]

/** Lathes stand along Y in three.js. The lens lies along Z, front at +Z. */
const alongZ = <G extends BufferGeometry>(geometry: G) =>
  geometry.rotateX(Math.PI / 2)

/**
 * A closed profile spun around the axis. Every corner gets a small chamfer:
 * on dark metal, that thin bright line is most of what you see.
 */
export function turned(profile: Point[], chamfer = 0.012) {
  const points: Vector2[] = []
  const at = (i: number) =>
    new Vector2(...profile[(i + profile.length) % profile.length])
  for (let i = 0; i <= profile.length; i++) {
    const corner = at(i)
    const towards = (other: Vector2, by: number) =>
      corner.clone().add(
        other
          .clone()
          .sub(corner)
          .setLength(Math.min(by, other.distanceTo(corner) / 2.2)),
      )
    points.push(
      towards(at(i - 1), chamfer * 2),
      towards(at(i - 1), chamfer),
      towards(at(i + 1), chamfer),
      towards(at(i + 1), chamfer * 2),
    )
  }
  return alongZ(new LatheGeometry(points, 160))
}

/** A grip ring: flat ribs cut into a tube. */
export function ribbed(
  radius: number,
  inner: number,
  length: number,
  {ribs = 72, depth = 0.045} = {},
) {
  const shape = new Shape()
  const step = (Math.PI * 2) / ribs
  for (let i = 0; i < ribs; i++) {
    for (const [offset, r] of [
      [0, radius],
      [0.56, radius],
      [0.7, radius - depth],
      [0.86, radius - depth],
    ]) {
      const angle = (i + offset) * step
      const x = Math.cos(angle) * r
      const y = Math.sin(angle) * r
      if (i === 0 && offset === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
  }
  shape.closePath()
  shape.holes.push(new Path().absarc(0, 0, inner, 0, Math.PI * 2, true))
  const bevel = 0.014
  const geometry = new ExtrudeGeometry(shape, {
    depth: length - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 80,
  }).translate(0, 0, -length / 2 + bevel)
  return toCreasedNormals(geometry, Math.PI / 5)
}

/** One polished face: part of a sphere, `height` proud of its own edge. */
export function glassFace(radius: number, height: number, z: number) {
  const points: Vector2[] = []
  const bulge = Math.abs(height) < 0.001 ? 0.001 : height
  const sphere = (radius ** 2 + bulge ** 2) / (2 * bulge)
  for (let i = 0; i <= 40; i++) {
    const r = (i / 40) * radius
    const drop = sphere - Math.sign(sphere) * Math.sqrt(sphere ** 2 - r ** 2)
    points.push(new Vector2(r, z + bulge - drop))
  }
  return alongZ(new LatheGeometry(points, 128))
}

export const glassEdge = (radius: number, from: number, to: number) =>
  alongZ(
    new CylinderGeometry(radius, radius, to - from, 128, 1, true),
  ).translate(0, 0, (from + to) / 2)

export const iris = {
  blades: 11,
  open: 0.6,
  width: 0.27,
  /** Distance of each blade's pivot from the axis. */
  pivot: 0.74,
}

/** One aperture blade, its pivot at the origin. */
export function bladeGeometry() {
  const {open, width, pivot} = iris
  const sweep = 2.45
  const shape = new Shape()
  shape.absarc(0, 0, open + width, -0.12, sweep, false)
  shape.absarc(0, 0, open, sweep, -0.12, true)
  return new ExtrudeGeometry(shape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.002,
    bevelSegments: 1,
    curveSegments: 48,
  }).translate(-pivot, 0, 0)
}

/** How far a blade turns on its pivot to leave a hole of this radius. */
export const bladeAngle = (hole: number) =>
  2 * Math.asin(Math.min((iris.open - hole) / (2 * iris.pivot), 1))

export const ring = (inner: number, outer: number, z: number) =>
  new RingGeometry(inner, outer, 160, 1).translate(0, 0, z)

export const band = (radius: number, length: number) =>
  alongZ(new CylinderGeometry(radius, radius, length, 160, 1, true))

function draw(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')!
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  paint(context)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  return texture
}

/** Text engraved round the front of the lens. */
export function nameRingTexture(
  text: string,
  radius: number,
  {color = '#e9e7e2', scale = 1} = {},
) {
  const size = 2048
  return draw(size, size, (context) => {
    context.translate(size / 2, size / 2)
    context.font = `500 ${74 * scale}px 'Geist'`
    context.fillStyle = color
    const r = radius * (size / 2)
    let angle = 0
    const spacing = 9 * scale
    const widthOf = (letter: string) =>
      context.measureText(letter).width + spacing
    const total = [...text].reduce((sum, letter) => sum + widthOf(letter), 0)
    angle = -total / r / 2
    for (const letter of text) {
      const half = widthOf(letter) / r / 2
      angle += half
      context.save()
      context.rotate(angle)
      context.fillText(letter, 0, -r)
      context.restore()
      angle += half
    }
  })
}

/** Marks around a ring, each centred on its own share of the circumference. */
export function scaleTexture(
  marks: {at: number; text: string; color?: string}[],
  {size = 92, ticks = 0, color: base = '#e9e7e2', tickColor = '#8b8b8f'} = {},
) {
  return draw(4096, 256, (context) => {
    context.font = `500 ${size}px 'Geist'`
    for (const {at, text, color = base} of marks) {
      context.fillStyle = color
      context.fillText(text, at * 4096, 118)
    }
    context.fillStyle = tickColor
    for (let i = 0; i < ticks; i++) {
      context.fillRect((i / ticks) * 4096, 214, 4, i % 5 ? 22 : 42)
    }
  })
}
