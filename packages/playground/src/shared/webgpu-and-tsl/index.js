/**
 * TSL uniforms driven by Backstage, on `WebGPURenderer`.
 *
 * - `autoAddUniforms()` registers a map of `uniform()` nodes shared by both
 *   meshes ("Global Uniforms").
 * - `autoAddObject(mesh, sheet, {uniforms})` adds per-mesh uniform nodes under
 *   `material.uniforms`, next to the node material's own props.
 *
 * No shim: Backstage writes each node's `.value` directly.
 */
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {getProject} from '@unseenco/backstage'
import {
  autoAddCamera,
  autoAddObject,
  autoAddUniforms,
} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {addPlayback} from '../../kit/playback'

// Import everything from three/webgpu to avoid duplicating the three bundle
import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGPURenderer,
} from 'three/webgpu'
import {
  color,
  dot,
  fract,
  screenCoordinate,
  screenUV,
  sin,
  uniform,
  vec2,
} from 'three/tsl'
import {createLiquidMaterial} from './liquid'
import state from './state.json'

studio.initialize(demoStudio('WebGPU and TSL', httpVersionsProvider))

const canvas = document.getElementById('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'WebGPU and TSL',
  description:
    'The orb and the ring read the same <strong>Global Uniforms</strong>. Each also has uniforms of its own, under its material.',
  breakout: 0.1,
})

const globalUniforms = {
  uSwell: uniform(0.35),
  uFineness: uniform(0.55),
  uFilm: uniform(1.5),
  uTint: uniform(new Color('#9aa0ad')),
}

async function main() {
  const renderer = new WebGPURenderer({antialias: true, canvas})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = NeutralToneMapping
  // Uses WebGL 2 when the browser has no WebGPU.
  await renderer.init()
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  shell.root.dataset.backend = backend

  const scene = new Scene()
  scene.name = 'Liquid'
  scene.environment = createStudioLight(renderer)
  const pool = screenUV.sub(vec2(0.5, 0.4)).mul(vec2(1.5, 1.2)).length()
  scene.backgroundNode = color(0x15171d)
    .mul(pool.oneMinus().clamp().pow(2))
    .add(color(0x040405))
    // Dithered, because a glow this dark bands.
    .add(
      fract(sin(dot(screenCoordinate, vec2(12.9898, 78.233))).mul(43758.5453))
        .sub(0.5)
        .mul(0.003),
    )

  const camera = new PerspectiveCamera(30, 1, 0.1, 500)
  camera.name = 'Camera'
  camera.position.set(0, 0.6, 14.4)
  camera.lookAt(0, 0, 0)

  const orbUniforms = {
    uRipple: uniform(0.02),
    uShift: uniform(0),
    uGlow: uniform(0.35),
  }
  const orb = new Mesh(
    new SphereGeometry(1.95, 256, 192),
    createLiquidMaterial('Orb Material', globalUniforms, orbUniforms),
  )
  orb.name = 'Orb'
  scene.add(orb)

  const ringUniforms = {
    uRipple: uniform(0.1),
    uShift: uniform(0.35),
    uGlow: uniform(0.35),
  }
  const ring = new Mesh(
    new TorusGeometry(3.4, 0.4, 96, 420),
    createLiquidMaterial('Ring Material', globalUniforms, ringUniforms),
  )
  ring.name = 'Ring'
  ring.rotation.set(1.2, 0.32, 0)
  scene.add(ring)

  const project = getProject('WebGPU and TSL', {state})
  await project.ready
  const sheet = project.sheet('Scene')

  autoAddCamera(camera, sheet, {scene})
  autoAddUniforms(globalUniforms, sheet, {
    objectKey: 'Global Uniforms',
    gui: {
      uSwell: {min: 0, max: 1.5},
      uFineness: {min: 0.1, max: 4},
      uFilm: {min: 0, max: 5},
    },
  })
  const localGui = {
    uRipple: {min: 0, max: 1},
    uShift: {min: 0, max: 1},
    uGlow: {min: 0, max: 2},
  }
  autoAddObject(ring, sheet, {uniforms: ringUniforms, uniformsGui: localGui})
  autoAddObject(orb, sheet, {uniforms: orbUniforms, uniformsGui: localGui})

  // For console / automated checks.
  window.__tslUniformsDemo = {
    sheet,
    globalUniforms,
    ringUniforms,
    orbUniforms,
  }

  const devtools = buildExtension({renderer, scenes: [{scene, camera}], studio})
  studio.extend(devtools.extension)
  bindDockedThreeViewport({studio, canvas, renderer, cameras: camera})

  function render() {
    requestAnimationFrame(render)
    devtools.update()
    frameFreeArea(shell, camera, canvas, 1.5)
    renderer.render(scene, devtools.getCamera())
  }
  render()
  void addPlayback(shell, sheet, {loop: true, still: 5})
}

/** Softboxes in a black room: metal is only as good as what it reflects. */
function createStudioLight(renderer) {
  const room = new Scene()
  room.add(
    new Mesh(
      new SphereGeometry(20, 32, 16),
      new MeshBasicMaterial({color: 0x4a5266, side: BackSide}),
    ),
  )
  for (const [position, size, power, tint = 0xffffff] of [
    [[-7, 4, 5], [5, 9], 4.5],
    [[8, 2, 2], [2, 12], 7],
    [[0, 9, 1], [12, 4], 5],
    [[2, -8, 3], [10, 2.5], 1.6, 0xffd9b8],
    [[0, 2, -9], [14, 1.6], 5, 0xc9dcff],
    // Narrow black cards, for the dark lines that make metal look like metal.
    [[2.2, 0, 9], [1.4, 14], 0.01],
    [[-3.4, 0, 8], [0.7, 14], 0.01],
    [[-9, 0, -1], [3, 14], 0.01],
  ]) {
    const panel = new Mesh(
      new BoxGeometry(...size, 0.1),
      new MeshBasicMaterial({color: new Color(tint).multiplyScalar(power)}),
    )
    panel.position.set(...position)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  return new PMREMGenerator(renderer).fromScene(room, 0.015).texture
}

main().catch(console.error)
