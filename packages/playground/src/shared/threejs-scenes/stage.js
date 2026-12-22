import {types} from '@unseenco/backstage'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  BoxGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  TextureLoader,
} from 'three'
import noiseTextureUrl from './textures/noise.jpg?url'

/**
 * A model theatre. Between them its objects cover what `autoAddObject()` has to
 * handle: a shared material, a shader material, an instanced mesh, a texture
 * made in code and an object with no geometry.
 */
export async function createStage(sheet) {
  const scene = new Scene()
  scene.name = 'Stage'
  scene.background = new Color(0x0b0b10)
  scene.fog = new FogExp2(0x0b0b10, 0.008)
  scene.add(new HemisphereLight(0x8c96c8, 0x4a2c34, 1.6))
  const side = new DirectionalLight(0xffc9b0, 2.6)
  side.position.set(-9, 5, 5)
  scene.add(side)

  const camera = new PerspectiveCamera(38, 1, 0.1, 200)
  camera.name = 'Camera'
  // Looks below the set, which puts it in the space above the sequencer.
  camera.position.set(0, 4.5, 27)
  camera.lookAt(0, 0.7, 0)

  const backdrop = await createBackdrop()
  const floor = createFloor()
  const [curtainLeft, curtainRight] = createCurtains()
  const seats = createSeats()

  const moon = new Mesh(
    new SphereGeometry(1.1, 48, 32),
    new MeshStandardMaterial({
      name: 'Moon',
      color: 0xfff3dc,
      emissive: 0xffd9a0,
      emissiveIntensity: 0.35,
      roughness: 0.9,
    }),
  )
  moon.name = 'Moon'
  moon.position.set(2.1, 4.6, -2.2)

  // An empty object the spotlight follows: move it with the gizmo.
  const mark = new Object3D()
  mark.name = 'Spotlight mark'
  mark.position.set(-1.2, 0.2, 0.6)
  const spot = new SpotLight(0xffe2b8, 420, 0, 0.26, 0.55)
  spot.position.set(-6, 11, 9)
  spot.target = mark

  const actor = new Mesh(
    new BoxGeometry(1.3, 2.2, 1.3),
    new MeshStandardMaterial({
      name: 'Crate',
      color: 0xe88470,
      roughness: 0.6,
    }),
  )
  actor.name = 'Crate'
  actor.position.set(-1.2, 1.3, 0.4)
  actor.rotation.y = 0.5

  const set = new Group()
  set.name = 'Set'
  set.add(actor, moon)
  scene.add(backdrop, floor, curtainLeft, curtainRight, seats, set, spot, mark)

  autoAddCamera(camera, sheet, {scene})
  for (const object of [set, actor, moon, floor, backdrop, seats]) {
    autoAddObject(object, sheet)
  }
  // Both curtains use the same named material, so it gets an object of its own
  // under "Shared Materials" and shows up in the props of each curtain.
  autoAddObject(curtainLeft, sheet)
  autoAddObject(curtainRight, sheet)

  // `additionalConfig` adds your own props next to the automatic ones.
  const markObject = autoAddObject(mark, sheet, {
    additionalConfig: {
      light: {
        power: types.number(420, {range: [0, 1200]}),
        flicker: types.number(0, {range: [0, 1], nudgeMultiplier: 0.01}),
      },
    },
    // Not saved with the project: handy for trying something out.
    transient: ['light.flicker'],
  })
  let light = {power: 420, flicker: 0}
  markObject.onValuesChange((values) => {
    light = values.light
  })

  // Sheet props belong to the scene as a whole.
  sheet
    .props({
      fog: types.number(0.008, {range: [0, 0.1], nudgeMultiplier: 0.001}),
      background: types.rgba({r: 0.043, g: 0.043, b: 0.063, a: 1}),
    })
    .onValuesChange(({fog, background}) => {
      scene.fog.density = fog
      const {r, g, b} = background
      scene.background.setRGB(r, g, b, SRGBColorSpace)
      scene.fog.color.copy(scene.background)
    })

  return {
    scene,
    camera,
    onFrame(elapsed) {
      backdrop.material.uniforms.uTime.value = elapsed
      const flicker = 0.5 + 0.5 * Math.sin(elapsed * 31) * Math.sin(elapsed * 7)
      spot.intensity = light.power * (1 - light.flicker * flicker)
    },
  }
}

/** The painted sky at the back, with a `ShaderMaterial`. */
async function createBackdrop() {
  const noise = await new TextureLoader().loadAsync(noiseTextureUrl)
  noise.wrapS = noise.wrapT = RepeatWrapping
  const material = new ShaderMaterial({
    name: 'Backdrop',
    uniforms: {
      uSky: {value: new Color(0x26346b)},
      uHorizon: {value: new Color(0xd9705f)},
      uClouds: {value: 0.35},
      uNoise: {value: noise},
      uTime: {value: 0},
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSky;
      uniform vec3 uHorizon;
      uniform float uClouds;
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec3 color = mix(uHorizon, uSky, smoothstep(0.0, 0.75, vUv.y));
        vec2 drift = vUv * vec2(0.16, 0.5) + vec2(uTime * 0.003, 0.0);
        float noise = texture2D(uNoise, drift).r * texture2D(uNoise, drift * 2.1).r;
        color = mix(color, uHorizon + 0.15, smoothstep(0.15, 0.6, noise) * uClouds);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
  const backdrop = new Mesh(new PlaneGeometry(15, 7.5), material)
  backdrop.name = 'Backdrop'
  backdrop.position.set(0, 3.9, -4)
  return backdrop
}

/** Floorboards, with a texture made in code rather than loaded from a URL. */
function createFloor() {
  const boards = 12
  const data = new Uint8Array(boards * 4)
  for (let i = 0; i < boards; i++) {
    const shade = 150 + ((i * 47) % 60)
    data.set([shade, shade * 0.78, shade * 0.62, 255], i * 4)
  }
  const map = new DataTexture(data, boards, 1)
  map.colorSpace = SRGBColorSpace
  map.needsUpdate = true
  const floor = new Mesh(
    new BoxGeometry(15, 0.4, 9),
    new MeshStandardMaterial({name: 'Floorboards', map, roughness: 0.75}),
  )
  floor.name = 'Floor'
  floor.position.y = -0.2
  return floor
}

function createCurtains() {
  const material = new MeshStandardMaterial({
    name: 'Velvet',
    color: 0xb23a44,
    roughness: 0.85,
    side: 2,
  })
  return ['Left', 'Right'].map((side, i) => {
    const geometry = new PlaneGeometry(3.4, 8.4, 60, 1)
    const position = geometry.attributes.position
    for (let v = 0; v < position.count; v++) {
      position.setZ(v, Math.sin(position.getX(v) * 9) * 0.22)
    }
    geometry.computeVertexNormals()
    const curtain = new Mesh(geometry, material)
    curtain.name = `Curtain ${side}`
    curtain.position.set(i ? 6.7 : -6.7, 4.1, 3)
    return curtain
  })
}

/** The front rows, in one instanced mesh with a colour per seat. */
function createSeats() {
  const columns = 13
  const rows = 2
  const seats = new InstancedMesh(
    new BoxGeometry(0.95, 1.1, 0.35),
    new MeshStandardMaterial({name: 'Seats', roughness: 0.8}),
    columns * rows,
  )
  seats.name = 'Seats'
  seats.position.set(0, -1.5, 8)
  const dummy = new Object3D()
  const color = new Color()
  for (let i = 0; i < columns * rows; i++) {
    const row = Math.floor(i / columns)
    dummy.position.set(((i % columns) - (columns - 1) / 2) * 1.2, 0, row * 1.8)
    dummy.updateMatrix()
    seats.setMatrixAt(i, dummy.matrix)
    seats.setColorAt(i, color.setHSL(0.63, 0.24, 0.3 + ((i * 7) % 5) * 0.05))
  }
  return seats
}
