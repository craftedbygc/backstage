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
import studio from '@unseenco/backstage/studio'
import {getProject} from '@unseenco/backstage'
import {
  autoAddCamera,
  autoAddObject,
  autoAddUniforms,
} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'
import {bindDockedThreeViewport} from '../../kit/bindDockedThreeViewport'
import {mountDemoShell} from '../../kit/demoShell'

// Import everything from three/webgpu to avoid duplicating the three bundle
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusKnotGeometry,
  WebGPURenderer,
} from 'three/webgpu'
import {
  float,
  fract,
  mix,
  normalLocal,
  positionLocal,
  sin,
  step,
  time,
  uniform,
  uv,
} from 'three/tsl'

studio.initialize()

const canvas = document.getElementById('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'WebGPU and TSL',
  description:
    'Both shapes read the same <strong>Global Uniforms</strong>. Each also has uniforms of its own, under its material.',
})

const globalUniforms = {
  uWaveAmp: uniform(0.15),
  uWaveFreq: uniform(3),
  uTint: uniform(new Color('#e88470')),
}

function createWavyMaterial(name, local) {
  const material = new MeshStandardNodeMaterial({
    roughness: 0.4,
    metalness: 0.1,
  })
  material.name = name

  const wave = sin(
    positionLocal.y.mul(globalUniforms.uWaveFreq).add(time.mul(2)),
  )
  material.positionNode = positionLocal.add(
    normalLocal.mul(wave.mul(globalUniforms.uWaveAmp)),
  )

  const stripes = step(0.5, fract(uv().x.mul(float(local.uStripes))))
  material.colorNode = mix(local.uBase, globalUniforms.uTint, stripes)
  material.emissiveNode = globalUniforms.uTint.mul(local.uGlow)
  return material
}

async function main() {
  const renderer = new WebGPURenderer({antialias: true, canvas})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  // Uses WebGL 2 when the browser has no WebGPU.
  await renderer.init()
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  shell.root.dataset.backend = backend

  const scene = new Scene()
  scene.name = 'TSL Scene'
  scene.background = new Color(0x0b0b10)

  const camera = new PerspectiveCamera(38, 1, 0.1, 500)
  camera.name = 'Camera'
  // Looks below the shapes, which puts them above the sequencer.
  camera.position.set(0, 1, 26)
  camera.lookAt(0, -2.7, 0)

  const keyLight = new DirectionalLight(0xfff0dc, 3)
  keyLight.position.set(4, 8, 6)
  scene.add(keyLight, new HemisphereLight(0x9aa8e0, 0x3a2430, 1.4))

  const knotUniforms = {
    uBase: uniform(new Color('#26346b')),
    uStripes: uniform(8, 'int'),
    uGlow: uniform(0.1),
  }
  const knot = new Mesh(
    new TorusKnotGeometry(2, 0.6, 200, 32),
    createWavyMaterial('Knot Material', knotUniforms),
  )
  knot.name = 'Knot'
  knot.position.x = -3.5
  scene.add(knot)

  const sphereUniforms = {
    uBase: uniform(new Color('#f3cf63')),
    uStripes: uniform(4, 'int'),
    uGlow: uniform(0),
  }
  const sphere = new Mesh(
    new SphereGeometry(2.4, 96, 64),
    createWavyMaterial('Sphere Material', sphereUniforms),
  )
  sphere.name = 'Sphere'
  sphere.position.x = 3.5
  scene.add(sphere)

  const project = getProject('TSL uniforms demo')
  await project.ready
  const sheet = project.sheet('Scene')

  autoAddCamera(camera, sheet, {scene})
  autoAddUniforms(globalUniforms, sheet, {
    objectKey: 'Global Uniforms',
    gui: {uWaveAmp: {min: 0, max: 1}, uWaveFreq: {min: 0, max: 10}},
  })
  const localGui = {uGlow: {min: 0, max: 2}, uStripes: {min: 1, max: 32}}
  autoAddObject(knot, sheet, {uniforms: knotUniforms, uniformsGui: localGui})
  autoAddObject(sphere, sheet, {
    uniforms: sphereUniforms,
    uniformsGui: localGui,
  })

  // For console / automated checks.
  window.__tslUniformsDemo = {
    sheet,
    globalUniforms,
    knotUniforms,
    sphereUniforms,
  }

  const devtools = buildExtension({renderer, scenes: [{scene, camera}], studio})
  studio.extend(devtools.extension)
  bindDockedThreeViewport({studio, canvas, renderer, cameras: camera})

  function render() {
    requestAnimationFrame(render)
    devtools.update()
    renderer.render(scene, devtools.getCamera())
  }
  render()
}

main().catch(console.error)
