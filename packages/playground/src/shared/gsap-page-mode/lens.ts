import {
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SphereGeometry,
} from 'three'
import type {BufferGeometry, Material} from 'three'
import {
  band,
  bladeAngle,
  bladeGeometry,
  glassEdge,
  glassFace,
  iris,
  nameRingTexture,
  ribbed,
  ring,
  scaleTexture,
  turned,
} from './parts'

/** What each piece of glass is, front to back. Lengths are lens units. */
export const elements = [
  // `front` and `back` are how far each face bulges; negative is hollow.
  {
    name: 'Front',
    z: 0.72,
    radius: 0.84,
    front: 0.24,
    back: -0.07,
    edge: 0.14,
    coat: ['#8a5bff', '#ff9a3d'],
    apart: 3.55,
  },
  {
    name: 'Fluorite',
    z: 0.46,
    radius: 0.76,
    front: 0.19,
    back: -0.15,
    edge: 0.1,
    coat: ['#1fd6a4', '#5b7bff'],
    apart: 2.72,
  },
  {
    name: 'Doublet',
    z: 0.2,
    radius: 0.66,
    front: 0.07,
    back: -0.17,
    edge: 0.2,
    coat: ['#ff5f8a', '#ffb03d'],
    apart: 1.02,
  },
  {
    name: 'Flare',
    z: -0.26,
    radius: 0.6,
    front: -0.15,
    back: -0.05,
    edge: 0.13,
    coat: ['#3fb2ff', '#b06bff'],
    apart: -0.72,
  },
  {
    name: 'Crown',
    z: -0.46,
    radius: 0.64,
    front: 0.1,
    back: 0.15,
    edge: 0.1,
    coat: ['#ffb84d', '#ff5a7a'],
    apart: -1.4,
  },
  {
    name: 'Asphere',
    z: -0.7,
    radius: 0.68,
    front: 0.12,
    back: 0.07,
    edge: 0.08,
    coat: ['#7bffce', '#4b7dff'],
    apart: -2.12,
  },
] as const

/** How much each softbox shows in the glass; `view.ts` scales them with its power. */
export const boxWeights = {value: [0.9, 0.8, 0.7, 0.35, 0.8]}

export const stops = [1.2, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16]

/**
 * Coated glass. A lens shows you its lights, not itself, so this draws the
 * softboxes' reflections in the colour of the coating, and nothing else.
 */
const glassVertex = `
varying vec3 vNormal2;
varying vec3 vWorld;
void main() {
  vNormal2 = mat3(modelMatrix) * normal;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`
const glassFragment = `
uniform vec3 uCoatA;
uniform vec3 uCoatB;
uniform float uPower;
uniform float uTurn;
uniform float uBox[5];
varying vec3 vNormal2;
varying vec3 vWorld;

float softbox(vec3 ray, vec3 centre, vec2 size) {
  vec3 n = normalize(centre);
  float facing = dot(ray, n);
  if (facing < 0.02) return 0.0;
  vec3 hit = ray * length(centre) / facing;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec2 p = abs(vec2(dot(hit, right), dot(hit, cross(n, right))));
  vec2 inside = 1.0 - smoothstep(size - 0.6, size + 0.3, p);
  return inside.x * inside.y;
}

void main() {
  vec3 toEye = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormal2);
  n *= sign(dot(n, toEye) + 0.0001);
  float facing = clamp(dot(n, toEye), 0.0, 1.0);
  vec3 ray = reflect(-toEye, n);
  float c = cos(uTurn), s = sin(uTurn);
  ray.xz = mat2(c, -s, s, c) * ray.xz;

  float light = softbox(ray, vec3(-6.0, 4.0, 5.0), vec2(2.4, 5.0)) * uBox[0]
    + softbox(ray, vec3(7.0, 1.0, 3.0), vec2(0.7, 5.0)) * uBox[1]
    + softbox(ray, vec3(1.0, 8.0, 2.5), vec2(4.0, 1.4)) * uBox[2]
    + softbox(ray, vec3(-2.0, -7.0, 3.0), vec2(3.0, 0.8)) * uBox[3]
    + softbox(ray, vec3(2.0, 2.0, -8.0), vec2(5.0, 0.8)) * uBox[4]
    // The rest of the room, barely there, so the glass is never just black.
    + 0.05 * smoothstep(-0.6, 1.0, ray.y) + 0.12 * smoothstep(0.2, 1.0, -ray.x);

  float rim = pow(1.0 - facing, 4.0);
  // The coating changes colour with the angle, as thin films do.
  vec3 coat = mix(uCoatB, uCoatA, smoothstep(0.35, 0.95, facing));
  vec3 colour = coat * light * 0.75 + vec3(1.0) * light * rim * 1.6;
  colour += coat * (0.012 + 0.16 * rim);
  gl_FragColor = vec4(colour * uPower, clamp(0.05 + rim * 0.5, 0.0, 1.0));
}
`

type ScaleLook = {
  color?: string
  accent?: string
  tickColor?: string
  size?: number
}

const stopMarks = () =>
  stops.map((stop, i) => ({at: 0.5 + (i - 4) * 0.045, text: String(stop)}))

/** The focus scale: the nearest distance is picked out in `accent`. */
const distanceScale = ({
  color,
  accent = '#e0a24a',
  tickColor,
  size = 1,
}: ScaleLook = {}) =>
  scaleTexture(
    ['∞', '5', '3', '2', '1.5', '1', '0.7', '0.5 m'].map((text, i) => ({
      at: 0.5 + (i - 3.5) * 0.055,
      text,
      color: i === 7 ? accent : undefined,
    })),
    {size: 84 * size, ticks: 160, color, tickColor},
  )

/** The Ocelli 35, built from turned profiles. No model file. */
export function createLens() {
  const black = new MeshPhysicalMaterial({
    color: 0x17181b,
    metalness: 0.85,
    roughness: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
  })
  const grip = new MeshPhysicalMaterial({
    color: 0x101113,
    metalness: 0.8,
    roughness: 0.36,
  })
  const inside = new MeshPhysicalMaterial({
    color: 0x060607,
    metalness: 0.3,
    roughness: 0.75,
    side: DoubleSide,
  })
  const brass = new MeshPhysicalMaterial({
    color: 0xc79a4e,
    metalness: 1,
    roughness: 0.24,
  })
  const steel = new MeshPhysicalMaterial({
    color: 0xd9dade,
    metalness: 1,
    roughness: 0.2,
  })
  const blade = new MeshPhysicalMaterial({
    color: 0x74777f,
    metalness: 0.95,
    roughness: 0.34,
    side: DoubleSide,
  })

  const group = new Group()
  /** Pieces that come apart: `apart` is where each one stops along the axis. */
  const pieces: {
    name: string
    object: Group
    radius: number
    z: number
    apart: number
  }[] = []
  const piece = (name: string, z: number, apart: number, radius: number) => {
    const object = new Group()
    object.position.z = z
    group.add(object)
    pieces.push({name, object, radius, z, apart})
    return object
  }
  const add = (parent: Group, geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material)
    parent.add(mesh)
    return mesh
  }
  const print = (map: ReturnType<typeof scaleTexture>) =>
    new MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })

  // Front ring, with the filter thread inside and the name round the glass.
  const nose = piece('Front ring', 0.94, 4.5, 1.08)
  add(
    nose,
    turned([
      [1.08, -0.12],
      [1.08, 0.1],
      [1.04, 0.16],
      [0.99, 0.16],
      [0.99, 0.02],
      [0.86, -0.06],
      [0.86, -0.12],
    ]),
    black,
  )
  for (let i = 0; i < 4; i++) {
    add(
      nose,
      turned(
        [
          [0.995, 0.045 + i * 0.026],
          [0.972, 0.055 + i * 0.026],
          [0.995, 0.065 + i * 0.026],
        ],
        0.002,
      ),
      black,
    )
  }
  const engraved = print(
    nameRingTexture(
      'OCELLI  35 mm  f/1.2      ASPHERICAL  ⌀ 58      NO. 00214',
      0.928,
    ),
  )
  add(nose, ring(0.86, 0.985, 0), engraved).position.z = 0.026

  const glass = elements.map(
    ({z, radius, front, back, edge, coat, ...rest}) => {
      const object = piece(rest.name, z, rest.apart, radius)
      const surface = new ShaderMaterial({
        vertexShader: glassVertex,
        fragmentShader: glassFragment,
        uniforms: {
          uCoatA: {value: new Color(coat[0])},
          uCoatB: {value: new Color(coat[1])},
          uPower: {value: 1},
          uTurn: {value: 0},
          uBox: boxWeights,
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      })
      const ground = new MeshPhysicalMaterial({
        color: 0x8d949c,
        roughness: 0.55,
        transparent: true,
        opacity: 0.5,
        emissive: new Color(coat[0]).lerp(new Color('#ffffff'), 0.45),
        side: DoubleSide,
        depthWrite: false,
      })
      const meshes = [
        add(object, glassFace(radius, front, edge / 2), surface),
        add(object, glassFace(radius, -back, -edge / 2), surface),
        add(object, glassEdge(radius, -edge / 2, edge / 2), ground),
      ]
      /** `curve` scales both faces' bulge, `size` the radius. */
      const reshape = (curve: number, size: number) => {
        const r = radius * size
        meshes[0].geometry.dispose()
        meshes[1].geometry.dispose()
        meshes[2].geometry.dispose()
        meshes[0].geometry = glassFace(r, front * curve, edge / 2)
        meshes[1].geometry = glassFace(r, -back * curve, -edge / 2)
        meshes[2].geometry = glassEdge(r, -edge / 2, edge / 2)
        pieces.find((p) => p.name === rest.name)!.radius = r
      }
      return {name: rest.name, surface, ground, reshape}
    },
  )

  // Focus ring.
  const focus = piece('Focus ring', 0.47, 1.9, 1.17)
  const collar = (z: number) =>
    add(
      focus,
      turned([
        [1.13, z - 0.03],
        [1.13, z + 0.03],
        [0.97, z + 0.03],
        [0.97, z - 0.03],
      ]),
      black,
    )
  collar(0.31)
  collar(-0.31)
  const ribs = add(focus, ribbed(1.17, 0.97, 0.52), grip)

  // The iris, and the ring that sets it.
  const diaphragm = piece('Iris', -0.02, 0.14, 1.12)
  add(
    diaphragm,
    turned([
      [1.12, -0.17],
      [1.12, 0.1],
      [1.09, 0.13],
      [0.92, 0.13],
      [0.92, -0.17],
    ]),
    black,
  )
  add(diaphragm, ring(iris.open + 0.02, 0.94, 0.05), inside)
  add(diaphragm, ring(iris.open + 0.02, 0.94, -0.06), inside)
  const stopRing = new Group()
  diaphragm.add(stopRing)
  const stopPrint = print(scaleTexture(stopMarks()))
  add(stopRing, band(1.1215, 0.19), stopPrint).position.z = -0.03
  const shape = bladeGeometry()
  let blades: Mesh[] = []
  let arms: Group[] = []
  const buildBlades = (count: number) => {
    diaphragm.remove(...arms)
    arms = []
    blades = Array.from({length: count}, (_, i) => {
      const arm = new Group()
      arm.rotation.z = (i / count) * Math.PI * 2
      const pivot = new Group()
      pivot.position.x = iris.pivot
      // Each blade leans a little, so it lies over the next one all the way round.
      pivot.rotation.x = 0.035
      const mesh = new Mesh(shape, blade)
      pivot.add(mesh)
      arm.add(pivot)
      diaphragm.add(arm)
      arms.push(arm)
      return mesh
    })
  }
  buildBlades(iris.blades)

  const rear = piece('Barrel', -0.52, -3.1, 1.1)
  add(
    rear,
    turned([
      [1.1, 0.32],
      [0.93, 0.32],
      [0.93, -0.32],
      [1.02, -0.32],
      [1.02, -0.22],
      [1.1, -0.1],
    ]),
    black,
  )
  const distancePrint = print(distanceScale())
  add(rear, band(1.102, 0.3), distancePrint).position.z = 0.13
  const dot = new MeshPhysicalMaterial({
    color: 0xe5301f,
    roughness: 0.25,
    clearcoat: 1,
  })
  const index = add(rear, new SphereGeometry(0.035, 24, 16), dot)
  index.position.set(0, 1.055, -0.2)

  // Looking into a lens, you see its dark insides. Taken apart, you see through.
  const depth = new MeshBasicMaterial({
    color: 0x020203,
    transparent: true,
    side: DoubleSide,
  })
  add(rear, ring(0, 0.95, -0.3), depth)

  // Bayonet: brass body, steel face, three lugs.
  const mount = piece('Mount', -0.94, -4.25, 1.02)
  add(
    mount,
    turned([
      [1.02, 0.1],
      [0.8, 0.1],
      [0.8, -0.08],
      [1.02, -0.08],
    ]),
    steel,
  )
  add(
    mount,
    turned([
      [0.88, -0.07],
      [0.72, -0.07],
      [0.72, -0.27],
      [0.88, -0.27],
    ]),
    brass,
  )
  for (let i = 0; i < 3; i++) {
    const lug = new Mesh(lugGeometry(), brass)
    lug.rotation.z = (i / 3) * Math.PI * 2
    lug.position.z = -0.27
    mount.add(lug)
  }
  for (let i = 0; i < 8; i++) {
    const angle = -Math.PI / 2 + (i - 3.5) * 0.11
    const contact = add(mount, new SphereGeometry(0.022, 16, 8), brass)
    contact.position.set(Math.cos(angle) * 0.8, Math.sin(angle) * 0.8, -0.27)
  }

  return {
    group,
    pieces,
    glass,
    focus,
    depth,
    materials: {barrel: black, grip, inside, brass, steel, blade, dot},
    /** Index dot, `size` times as big as it was drawn. */
    setDotSize(size: number) {
      index.scale.setScalar(size)
    },
    /** New texture each time: the old one is released. */
    setEngraving(text: string, color: string, scale: number) {
      engraved.map?.dispose()
      engraved.map = nameRingTexture(text, 0.928, {color, scale})
      engraved.needsUpdate = true
    },
    setScales(look: ScaleLook) {
      stopPrint.map?.dispose()
      distancePrint.map?.dispose()
      stopPrint.map = scaleTexture(stopMarks(), {
        size: 92 * (look.size ?? 1),
        color: look.color,
        tickColor: look.tickColor,
      })
      distancePrint.map = distanceScale(look)
    },
    setRibs(count: number, depth: number) {
      ribs.geometry.dispose()
      ribs.geometry = ribbed(1.17, 0.97, 0.52, {ribs: count, depth})
    },
    setBlades: buildBlades,
    /** `f` is the f-number, so the hole is its reciprocal. */
    setAperture(f: number) {
      const angle = bladeAngle((iris.open * stops[0]) / f)
      for (const mesh of blades) mesh.rotation.z = angle
      stopRing.rotation.z = Math.log2(f / 4) * 0.14
    },
  }
}

function lugGeometry() {
  const geometry = turned([
    [0.96, 0],
    [0.86, 0],
    [0.86, 0.06],
    [0.96, 0.06],
  ])
  // A third of a turn of the lathe, less the gaps the camera's lugs pass by.
  geometry.setDrawRange(0, Math.floor((geometry.index!.count * 0.2) / 6) * 6)
  return geometry
}
