import {
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three'
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {finishes} from './scene'

/** A rounded rectangle, centred. */
function roundedRect(width: number, height: number, radius: number) {
  const x = width / 2
  const y = height / 2
  const shape = new Shape()
  shape.moveTo(-x + radius, -y)
  shape.lineTo(x - radius, -y)
  shape.absarc(x - radius, -y + radius, radius, -Math.PI / 2, 0, false)
  shape.lineTo(x, y - radius)
  shape.absarc(x - radius, y - radius, radius, 0, Math.PI / 2, false)
  shape.lineTo(-x + radius, y)
  shape.absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI, false)
  shape.lineTo(-x, -y + radius)
  shape.absarc(-x + radius, -y + radius, radius, Math.PI, Math.PI * 1.5, false)
  return shape
}

/** A rounded slab. Extruded shapes come with flat normals, so smooth them. */
const pillow = (shape: Shape, depth: number, bevel: number) =>
  toCreasedNormals(
    new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 14,
      curveSegments: 40,
    }),
    Math.PI / 5,
  )

/** A knit, drawn once and used as a bump map. */
function createKnit() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  context.fillStyle = '#000'
  context.fillRect(0, 0, 64, 64)
  context.strokeStyle = '#fff'
  context.lineWidth = 7
  context.lineCap = 'round'
  for (const [x, y] of [
    [16, 16],
    [48, 16],
    [32, 48],
    [0, 48],
    [64, 48],
  ]) {
    context.beginPath()
    context.moveTo(x - 9, y - 9)
    context.lineTo(x, y + 7)
    context.lineTo(x + 9, y - 9)
    context.stroke()
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

/** Over-ear headphones built from a few extruded shapes. No model file. */
export function createHeadphones() {
  const knit = createKnit()
  const shell = new MeshPhysicalMaterial({
    color: finishes[0].color,
    metalness: 0.92,
    roughness: 0.4,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
  })
  const steel = new MeshPhysicalMaterial({
    color: 0xe4e4e6,
    metalness: 1,
    roughness: 0.09,
  })
  const fabric = new MeshPhysicalMaterial({
    color: finishes[0].fabric,
    roughness: 1,
    bumpMap: knit,
    bumpScale: 1.2,
    sheen: 0.6,
    sheenRoughness: 0.5,
  })
  const dark = new MeshPhysicalMaterial({color: 0x101012, roughness: 0.7})

  const group = new Group()

  const cups = [-1, 1].map((side) => {
    const cup = new Group()

    const body = new Mesh(
      pillow(roundedRect(0.78, 1.02, 0.36), 0.2, 0.17),
      shell,
    )
    const cushionShape = roundedRect(0.8, 1.04, 0.38)
    cushionShape.holes.push(roundedRect(0.42, 0.66, 0.2))
    const cushionGeometry = pillow(cushionShape, 0.14, 0.13)
    // Extruded UVs are in world units, so this is how fine the knit is.
    const uv = cushionGeometry.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 26, uv.getY(i) * 26)
    }
    const cushion = new Mesh(cushionGeometry, fabric)
    cushion.position.z = -0.36
    const speaker = new Mesh(
      pillow(roundedRect(0.5, 0.74, 0.2), 0.04, 0.02),
      dark,
    )
    speaker.position.z = -0.24
    cup.add(body, cushion, speaker)

    // The thin dark line where the cushion meets the shell.
    const seam = new Mesh(
      pillow(roundedRect(0.84, 1.08, 0.38), 0.03, 0.05),
      dark,
    )
    seam.position.z = -0.17
    cup.add(seam)

    if (side === 1) {
      const crown = new Mesh(
        new CylinderGeometry(0.085, 0.085, 0.14, 48),
        steel,
      )
      crown.position.set(0.24, 0.7, 0.1)
      crown.rotation.z = -0.32
      const button = new Mesh(new CapsuleGeometry(0.045, 0.2, 8, 24), steel)
      button.position.set(-0.2, 0.68, 0.1)
      button.rotation.z = Math.PI / 2 + 0.24
      button.scale.set(1, 1, 0.8)
      cup.add(crown, button)
    }

    // Face outwards, leaning in a little at the bottom, as they sit on a head.
    cup.rotation.y = (side * Math.PI) / 2
    const pivot = new Group()
    pivot.position.set(side * 0.94, -0.62, 0)
    pivot.add(cup)
    group.add(pivot)

    const stem = new Mesh(new CylinderGeometry(0.04, 0.04, 0.62, 32), steel)
    stem.position.set(side * 1.02, 0.2, 0)
    stem.rotation.z = side * 0.06
    group.add(stem)
    const collar = new Mesh(new CapsuleGeometry(0.062, 0.12, 8, 24), dark)
    collar.position.set(side * 1.03, 0.44, 0)
    group.add(collar)
    return {pivot, side, body, cushion}
  })

  // The band: two rails that part over the head, with knit stretched between.
  const arc = (t: number, z: number, lift = 0) => {
    const angle = Math.PI * (1 - t)
    const spread = Math.min(1, Math.sin(Math.PI * t) * 2.1)
    return new Vector3(
      Math.cos(angle) * (1.04 + lift * 0.4),
      0.46 + Math.sin(angle) * (1.02 + lift),
      z * spread,
    )
  }
  for (const z of [-0.23, 0.23]) {
    const points = Array.from({length: 33}, (_, i) => arc(i / 32, z))
    group.add(
      new Mesh(
        new TubeGeometry(new CatmullRomCurve3(points), 160, 0.044, 20),
        shell,
      ),
    )
  }
  const canopy = createCanopy((t, v) => {
    const sag = 1 - (v * 2 - 1) ** 2
    return arc(0.1 + t * 0.8, (v - 0.5) * 0.44, -0.075 * sag)
  })
  group.add(new Mesh(canopy, fabric))

  fabric.side = 2
  return {group, cups, materials: {shell, steel, fabric, dark}}
}

function createCanopy(at: (t: number, v: number) => Vector3) {
  const columns = 90
  const rows = 14
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      positions.push(...at(i / columns, j / rows).toArray())
      uvs.push((i / columns) * 74, (j / rows) * 13)
      if (i === columns || j === rows) continue
      const a = i * (rows + 1) + j
      const b = a + rows + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
