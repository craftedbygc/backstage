import type {ISheetObject} from '@unseenco/backstage'
import {
  Color,
  HalfFloatType,
  Mesh,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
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
import {loop} from '../../kit/gl'
import {createSafeAreaCamera} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createLens} from './lens'
import {tags} from './scene'

type Numbers<K extends string> = Record<K, number>
type Rgba = {r: number; g: number; b: number; a: number}
type Values<V> = Pick<ISheetObject<{}>, 'address'> & {readonly value: V}

const radians = Math.PI / 180

/** Draws whatever pose the playhead is at. It has no motion of its own. */
export function createView({
  canvas,
  shell,
  lens,
  camera: cameraObject,
  light,
}: {
  canvas: HTMLCanvasElement
  shell: DemoShell
  lens: Values<
    Numbers<
      'turn' | 'tilt' | 'roll' | 'x' | 'y' | 'explode' | 'focus' | 'aperture'
    >
  >
  camera: Values<Numbers<'distance' | 'height' | 'lens'>>
  light: Values<
    Numbers<'turn' | 'softbox' | 'coating' | 'edges'> & {backdrop: Rgba}
  >
}) {
  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = NeutralToneMapping
  const scene = new Scene()
  scene.environment = createSoftboxEnvironment(renderer, {
    room: '#121418',
    panels: [
      {position: [-6, 4, 5], size: [3, 9], power: 9},
      {position: [7, 1, 3], size: [1.2, 11], power: 11, color: '#dfeaff'},
      {position: [1, 9, 1], size: [9, 2.4], power: 8},
      {position: [0, -8, 2], size: [8, 1.2], power: 2.5, color: '#ffcf9e'},
      {position: [3, 3, -9], size: [10, 1.6], power: 5},
    ],
  })

  const camera = new PerspectiveCamera(24, 1, 0.1, 100)
  const fitCamera = createSafeAreaCamera(shell, [camera])
  const model = createLens()
  scene.add(model.group)

  // The room behind: one soft pool of light, dithered so it doesn't band.
  const room = new ShaderMaterial({
    uniforms: {
      uColor: {value: new Color()},
      uCentre: {value: new Vector2(0.5, 0.5)},
      uSize: {value: new Vector2(1, 1)},
    },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec2 uCentre;
      uniform vec2 uSize;
      void main() {
        vec2 p = (gl_FragCoord.xy / uSize - uCentre) * vec2(uSize.x / uSize.y, 1.0);
        float pool = exp(-dot(p, p) * 2.6);
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(uColor * (0.1 + pool * 0.9) + (grain - 0.5) * 0.004, 1.0);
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
    model.group.position.set(pose.x, pose.y, 0)
    model.group.rotation.set(
      pose.tilt * radians,
      pose.turn * radians,
      pose.roll * radians,
    )
    model.focus.rotation.z = pose.focus * radians
    model.setAperture(pose.aperture)
    for (const {object, z, apart} of model.pieces) {
      object.position.z = z + (apart - z) * pose.explode
    }
    model.depth.opacity = Math.max(0, 1 - pose.explode * 6)
    const stop =
      pose.aperture < 9.95 ? pose.aperture.toFixed(1) : pose.aperture.toFixed(0)
    if (readout.textContent !== stop) readout.textContent = stop

    const {turn, softbox, coating, edges, backdrop} = light.value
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
      backdrop.r,
      backdrop.g,
      backdrop.b,
      SRGBColorSpace,
    )

    const area = shell.freeArea()
    // A tall, narrow page would crop the sides, so stand further back.
    const distance =
      cameraObject.value.distance *
      Math.max(1, 1.75 / (area.width / area.height))
    camera.fov = cameraObject.value.lens
    camera.position.set(0, cameraObject.value.height, distance)
    camera.lookAt(0, 0, 0)
    fitCamera()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    room.uniforms.uCentre.value.set(
      (area.x + area.width / 2) / width,
      1 - (area.y + area.height / 2) / height,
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
      labels[i].style.setProperty('--stem', `${stems[i]}px`)
      labels[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(
        1,
      )}px) translate(-50%, -100%)`
    })
  })
}
