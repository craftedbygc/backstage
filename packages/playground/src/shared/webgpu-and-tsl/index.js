/**
 * TSL uniforms driven by Backstage, on `WebGPURenderer`.
 *
 * - `autoAddUniforms()` registers a map of `uniform()` nodes shared by both
 *   meshes ("Global Uniforms").
 * - `autoAddObject()` finds the uniforms of a node material that were named with
 *   `setName()`, and puts them under `material.uniforms`. Ones used inside an
 *   `Fn()` can't be found, so `uRipple` is passed in `{uniforms}`.
 * - Props that a node replaces are listed under "Overridden by nodes".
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
import {addGrade} from '../../kit/props'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {addPlayback} from '../../kit/playback'

// Import everything from three/webgpu to avoid duplicating the three bundle
import {
  Color,
  Mesh,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGPURenderer,
} from 'three/webgpu'
import {
  dot,
  fract,
  screenCoordinate,
  screenUV,
  sin,
  uniform,
  vec2,
} from 'three/tsl'
import {createLiquidMaterial} from './liquid'
import {
  addBackgroundObject,
  addLookObject,
  addPageText,
  addRingShape,
  addSatellites,
  addStudioLight,
  addSurfaceObjects,
  createBackground,
  createSurface,
  pageCss,
  pageMarkup,
} from './props'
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
  markup: pageMarkup,
  css: pageCss,
})

// The rest of what the liquid's shader reads, as props.
const surface = createSurface()
const background = createBackground()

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
  const pool = screenUV
    .sub(vec2(background.x, background.y))
    .mul(vec2(background.width, background.height))
    .length()
  scene.backgroundNode = background.glow
    .mul(pool.oneMinus().clamp().pow(background.falloff))
    .add(background.base)
    // Dithered, because a glow this dark bands.
    .add(
      fract(sin(dot(screenCoordinate, vec2(12.9898, 78.233))).mul(43758.5453))
        .sub(0.5)
        .mul(background.grain),
    )

  const camera = new PerspectiveCamera(30, 1, 0.1, 500)
  camera.name = 'Camera'
  camera.position.set(0, 0.6, 14.4)
  camera.lookAt(0, 0, 0)

  const orbUniforms = {
    uRipple: uniform(0.02),
    uShift: uniform(0).setName('uShift'),
    uGlow: uniform(0.35).setName('uGlow'),
  }
  const orb = new Mesh(
    new SphereGeometry(1.95, 256, 192),
    createLiquidMaterial('Orb Material', globalUniforms, orbUniforms, surface),
  )
  orb.name = 'Orb'
  scene.add(orb)

  const ringUniforms = {
    uRipple: uniform(0.1),
    uShift: uniform(0.35).setName('uShift'),
    uGlow: uniform(0.35).setName('uGlow'),
  }
  const ring = new Mesh(
    new TorusGeometry(3.4, 0.4, 96, 420),
    createLiquidMaterial(
      'Ring Material',
      globalUniforms,
      ringUniforms,
      surface,
    ),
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
  for (const [mesh, {uRipple}] of [
    [ring, ringUniforms],
    [orb, orbUniforms],
  ]) {
    autoAddObject(mesh, sheet, {uniforms: {uRipple}, uniformsGui: localGui})
  }

  addSurfaceObjects(sheet, surface)
  addBackgroundObject(sheet, background)
  addLookObject(sheet, renderer)
  const updateLight = addStudioLight(sheet, renderer, scene)
  const updateRings = addRingShape(sheet, ring, scene)
  const updateSatellites = addSatellites(sheet, orb, scene)
  addPageText(shell, sheet)
  addGrade(shell, sheet)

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
    updateLight()
    updateRings()
    updateSatellites(performance.now() / 1000)
    devtools.update()
    if (studio.ui.isPageCovered) return // the device preview draws it
    frameFreeArea(shell, camera, canvas, 1.5)
    devtools.render((view) => renderer.render(scene, view))
  }
  render()
  void addPlayback(shell, sheet, {loop: true, still: 5})
}

main().catch(console.error)
