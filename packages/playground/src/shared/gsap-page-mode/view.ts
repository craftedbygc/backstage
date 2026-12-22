import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  CineonToneMapping,
  Color,
  HalfFloatType,
  LinearToneMapping,
  Mesh,
  NeutralToneMapping,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  ReinhardToneMapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type {DemoShell} from '../../kit/demoShell'
import {colour, num} from '../../kit/props'
import {loop} from '../../kit/gl'
import {createSafeAreaCamera} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {boxWeights, createLens} from './lens'
import {addLensObjects} from './lensProps'
import {tags} from './scene'

type Numbers<K extends string> = Record<K, number>
type Rgba = {r: number; g: number; b: number; a: number}
type Values<V> = Pick<ISheetObject<{}>, 'address'> & {readonly value: V}

const radians = Math.PI / 180

/** Draws whatever pose the playhead is at. It has no motion of its own. */
/**
 * The studio's softboxes. Each lights the metal through the environment map
 * and shows in the glass, where `weight` is how much.
 */
const softboxes = [
  {name: 'Key', position: [-6, 4, 5], size: [3, 9], power: 9, weight: 0.9},
  {
    name: 'Strip',
    position: [7, 1, 3],
    size: [1.2, 11],
    power: 11,
    color: '#dfeaff',
    weight: 0.8,
  },
  {name: 'Top', position: [1, 9, 1], size: [9, 2.4], power: 8, weight: 0.7},
  {
    name: 'Floor',
    position: [0, -8, 2],
    size: [8, 1.2],
    power: 2.5,
    color: '#ffcf9e',
    weight: 0.35,
  },
  {name: 'Back', position: [3, 3, -9], size: [10, 1.6], power: 5, weight: 0.8},
] as const

const tones = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  filmic: CineonToneMapping,
  reinhard: ReinhardToneMapping,
  linear: LinearToneMapping,
  none: NoToneMapping,
}

const hex = ({r, g, b}: Rgba) =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

export function createView({
  canvas,
  shell,
  sheet,
  lens,
  camera: cameraObject,
  light,
}: {
  canvas: HTMLCanvasElement
  shell: DemoShell
  sheet: ISheet
  lens: Values<
    Numbers<
      | 'turn'
      | 'tilt'
      | 'roll'
      | 'x'
      | 'y'
      | 'z'
      | 'scale'
      | 'explode'
      | 'focus'
      | 'aperture'
    >
  >
  camera: Values<
    Numbers<'distance' | 'height' | 'side' | 'orbit' | 'roll' | 'lens'>
  >
  light: Values<
    Numbers<'turn' | 'softbox' | 'coating' | 'edges'> & {
      backdrop: Rgba
      room: Rgba
    }
  >
}) {
  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = NeutralToneMapping
  const scene = new Scene()
  const boxes = softboxes.map(({name, position, size, power, ...rest}) => {
    const color = 'color' in rest ? rest.color : '#ffffff'
    return sheet.object(`Light / ${name} softbox`, {
      color: colour(color),
      power: num(power, 0, 30),
      size: num(1, 0.2, 3, 'size ×'),
      x: num(position[0], -14, 14),
      y: num(position[1], -14, 14),
      z: num(position[2], -14, 14),
    })
  })
  // The map is drawn again only when a softbox or the room changed.
  let drawn = ''
  const lightRoom = () => {
    const v = boxes.map((box) => box.value)
    const room = hex(light.value.room)
    const key = JSON.stringify([
      room,
      v.map((b) => [hex(b.color), b.power, b.size, b.x, b.y, b.z]),
    ])
    if (key === drawn) return
    drawn = key
    scene.environment?.dispose()
    scene.environment = createSoftboxEnvironment(renderer, {
      room,
      panels: v.map((b, i) => ({
        position: [b.x, b.y, b.z],
        size: [softboxes[i].size[0] * b.size, softboxes[i].size[1] * b.size],
        power: b.power,
        color: hex(b.color),
      })),
    })
  }
  lightRoom()

  const camera = new PerspectiveCamera(24, 1, 0.1, 100)
  const fitCamera = createSafeAreaCamera(shell, [camera])
  const model = createLens()
  scene.add(model.group)
  const {spread, shape} = addLensObjects(sheet, model)
  const glassNames = new Set<string>(model.glass.map(({name}) => name))

  // The room behind has its own look, and the picture has its own exposure.
  const backdrop = sheet.object('Backdrop', {
    edge: colour('#000000'),
    size: num(1, 0.2, 4, 'pool size ×'),
    floor: num(0.1, 0, 1),
    x: num(0, -1, 1, 'pool x'),
    y: num(0, -1, 1, 'pool y'),
    grain: num(0.004, 0, 0.1),
  })
  const look = sheet.object('Look', {
    exposure: num(1, 0, 4),
    tone: types.stringLiteral('neutral', {
      neutral: 'Neutral',
      aces: 'ACES',
      agx: 'AgX',
      filmic: 'Filmic',
      reinhard: 'Reinhard',
      linear: 'Linear',
      none: 'None',
    }),
    bloom: num(0.32, 0, 3),
    bloomRadius: num(0.55, 0, 1),
    bloomThreshold: num(1, 0, 3),
  })

  // The room behind: one soft pool of light, dithered so it doesn't band.
  const room = new ShaderMaterial({
    uniforms: {
      uColor: {value: new Color()},
      uCentre: {value: new Vector2(0.5, 0.5)},
      uSize: {value: new Vector2(1, 1)},
      uEdge: {value: new Color(0, 0, 0)},
      uLift: {value: 0.1},
      uPeak: {value: 0.9},
      uTight: {value: 2.6},
      uGrain: {value: 0.004},
    },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec2 uCentre;
      uniform vec2 uSize;
      uniform vec3 uEdge;
      uniform float uLift;
      uniform float uPeak;
      uniform float uTight;
      uniform float uGrain;
      void main() {
        vec2 p = (gl_FragCoord.xy / uSize - uCentre) * vec2(uSize.x / uSize.y, 1.0);
        float pool = exp(-dot(p, p) * uTight);
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(mix(uEdge, uColor, uLift + pool * uPeak) + (grain - 0.5) * uGrain, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  })
  const wall = new Mesh(new PlaneGeometry(2, 2), room)
  wall.frustumCulled = false
  wall.renderOrder = -1
  scene.add(wall)

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {type: HalfFloatType, samples: 4}),
  )
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.32, 0.55, 1)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const labels = Array.from(shell.page.querySelectorAll<HTMLElement>('.tag'))
  const tagged = Object.keys(tags).map(
    (name) => model.pieces.find((piece) => piece.name === name)!,
  )
  // Uneven, so neighbouring labels don't run into each other.
  const stems = [26, 58, 26, 26, 70, 48, 26]
  const readout = shell.stage.querySelector('.f-number')!
  const point = new Vector3()

  loop(() => {
    const {clientWidth: width, clientHeight: height} = canvas
    if (!width || !height) return
    const pixelRatio = Math.min(devicePixelRatio, 2)
    if (
      canvas.width !== Math.floor(width * pixelRatio) ||
      canvas.height !== Math.floor(height * pixelRatio)
    ) {
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(width, height, false)
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
      room.uniforms.uSize.value.set(canvas.width, canvas.height)
    }

    const pose = lens.value
    model.group.position.set(pose.x, pose.y, pose.z)
    const {width: girth, length} = shape.value
    model.group.scale.set(
      girth * pose.scale,
      girth * pose.scale,
      length * pose.scale,
    )
    model.group.rotation.set(
      pose.tilt * radians,
      pose.turn * radians,
      pose.roll * radians,
    )
    model.focus.rotation.z = pose.focus * radians
    model.setAperture(pose.aperture)
    const {glassSpread, housingSpread} = spread.value
    for (const {name, object, z, apart} of model.pieces) {
      const travel = glassNames.has(name) ? glassSpread : housingSpread
      object.position.z = z + (apart * travel - z) * pose.explode
    }
    model.depth.opacity = Math.max(0, 1 - pose.explode * 6)
    const stop =
      pose.aperture < 9.95 ? pose.aperture.toFixed(1) : pose.aperture.toFixed(0)
    if (readout.textContent !== stop) readout.textContent = stop

    lightRoom()
    boxes.forEach((box, i) => {
      boxWeights.value[i] =
        softboxes[i].weight * (box.value.power / softboxes[i].power)
    })
    const exposure = look.value
    renderer.toneMapping = tones[exposure.tone as keyof typeof tones]
    renderer.toneMappingExposure = exposure.exposure
    bloom.strength = exposure.bloom
    bloom.radius = exposure.bloomRadius
    bloom.threshold = exposure.bloomThreshold

    const {turn, softbox, coating, edges, backdrop: centre} = light.value
    scene.environmentIntensity = softbox
    scene.environmentRotation.y = turn * radians
    for (const {surface, ground} of model.glass) {
      surface.uniforms.uPower.value = coating
      surface.uniforms.uTurn.value = turn * radians
      // The edges are blackened in the barrel, and lit once they are out of it.
      ground.emissiveIntensity = edges
      ground.opacity = 0.06 + 0.5 * Math.min(1, pose.explode * 2)
    }
    room.uniforms.uColor.value.setRGB(
      centre.r,
      centre.g,
      centre.b,
      SRGBColorSpace,
    )
    const pool = backdrop.value
    room.uniforms.uEdge.value.setRGB(
      pool.edge.r,
      pool.edge.g,
      pool.edge.b,
      SRGBColorSpace,
    )
    room.uniforms.uLift.value = pool.floor
    room.uniforms.uPeak.value = 1 - pool.floor
    room.uniforms.uTight.value = 2.6 / pool.size ** 2
    room.uniforms.uGrain.value = pool.grain

    const area = shell.freeArea()
    // A tall, narrow page would crop the sides, so stand further back.
    const distance =
      cameraObject.value.distance *
      Math.max(1, 1.75 / (area.width / area.height))
    camera.fov = cameraObject.value.lens
    const {side, orbit, roll} = cameraObject.value
    camera.up.set(Math.sin(roll * radians), Math.cos(roll * radians), 0)
    camera.position.set(
      Math.sin(orbit * radians) * distance + side,
      cameraObject.value.height,
      Math.cos(orbit * radians) * distance,
    )
    camera.lookAt(side, 0, 0)
    fitCamera()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    room.uniforms.uCentre.value.set(
      (area.x + area.width / 2) / width + pool.x,
      1 - (area.y + area.height / 2) / height + pool.y,
    )

    composer.render()

    if (pose.explode < 0.05) return
    tagged.forEach(({object, radius}, i) => {
      // Straight up from the axis, whichever way the lens is rolled.
      object.getWorldPosition(point)
      point.y += radius + 0.1
      point.project(camera)
      const x = ((point.x + 1) / 2) * width
      const y = ((1 - point.y) / 2) * height
      labels[i].style.setProperty(
        '--stem',
        `calc(${stems[i]}px * var(--stem-scale, 1))`,
      )
      labels[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(
        1,
      )}px) translate(-50%, -100%)`
    })
  })
}
