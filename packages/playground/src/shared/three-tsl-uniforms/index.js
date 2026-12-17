/**
 * TSL uniforms driven by Backstage.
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
import {bindDockedThreeViewport} from '../utils/bindDockedThreeViewport'

// Import everything from three/webgpu to avoid duplicating the three bundle
import {
  Color,
  DirectionalLight,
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

const globalUniforms = {
  uWaveAmp: uniform(0.15),
  uWaveFreq: uniform(3),
  uTint: uniform(new Color('#ff7a3d')),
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
  const canvas = document.getElementById('canvas')
  const width = window.innerWidth
  const height = window.innerHeight

  const renderer = new WebGPURenderer({antialias: true, canvas})
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(width, height)
  await renderer.init()

  const scene = new Scene()
  scene.name = 'TSL Scene'
  scene.background = new Color(0x111827)

  const camera = new PerspectiveCamera(60, width / height, 0.1, 500)
  camera.name = 'Camera'
  camera.position.set(0, 0, 14)

  const keyLight = new DirectionalLight(0xffffff, 2)
  keyLight.position.set(4, 8, 6)
  scene.add(keyLight)

  const knotUniforms = {
    uBase: uniform(new Color('#3b4cff')),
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
    uBase: uniform(new Color('#14b8a6')),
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

  const project = getProject('Three TSL Uniforms')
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
  bindDockedThreeViewport({canvas, renderer, cameras: [camera]})

  function render() {
    requestAnimationFrame(render)
    devtools.update()
    renderer.render(scene, devtools.getCamera())
  }
  render()

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })
}

main().catch(console.error)
