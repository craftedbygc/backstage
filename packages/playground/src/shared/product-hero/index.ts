import {getProject, types} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  CanvasTexture,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {loop} from '../../kit/gl'
import {addPlayback, prefersReducedMotion} from '../../kit/playback'
import {createSafeAreaCamera, fitRenderer} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createHeadphones} from './headphones'
import {backdrop, css, finishes, markup} from './scene'
import state from './state.json'

/**
 * A product page. The canvas is transparent and sits between two layers of
 * DOM: the wordmark behind the headphones, the copy in front.
 *
 * The props are written by hand rather than with `autoAddObject()`: a designer
 * gets `turn` and `finish`, not every field of every mesh.
 */
studio.initialize(demoStudio('Product hero', httpVersionsProvider))

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  title: 'Product hero',
  description:
    'Select <strong>Headphones</strong> to turn, fold or repaint them. The colour dots on the page set the same props.',
  backdrop,
  breakout: 0.22,
  markup,
  css,
})
shell.page.appendChild(canvas)
const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!

const project = getProject('Product hero', {state})
const sheet = project.sheet('Hero')

const fine = {nudgeMultiplier: 0.01}
const hex = (value: string) => ({
  r: parseInt(value.slice(1, 3), 16) / 255,
  g: parseInt(value.slice(3, 5), 16) / 255,
  b: parseInt(value.slice(5, 7), 16) / 255,
  a: 1,
})

const product = sheet.object('Headphones', {
  finish: {
    shell: types.rgba(hex(finishes[0].color)),
    knit: types.rgba(hex(finishes[0].fabric)),
    roughness: types.number(0.4, {range: [0, 1], ...fine}),
  },
  turn: types.number(-28, {range: [-360, 360]}),
  tilt: types.number(6, {range: [-90, 90]}),
  roll: types.number(-7, {range: [-90, 90]}),
  fold: types.number(8, {range: [0, 90]}),
  x: types.number(0, {range: [-3, 3], ...fine}),
  y: types.number(0, {range: [-3, 3], ...fine}),
  hover: types.number(0.03, {range: [0, 0.3], ...fine}),
})
const cameraObject = sheet.object('Camera', {
  distance: types.number(8.9, {range: [1, 20], ...fine}),
  height: types.number(0.1, {range: [-3, 3], ...fine}),
  side: types.number(0, {range: [-3, 3], ...fine}),
  lens: types.number(24, {range: [8, 70], label: 'field of view'}),
})
const light = sheet.object('Studio light', {
  turn: types.number(0, {range: [-180, 180]}),
  softbox: types.number(0.82, {range: [0, 3], ...fine}),
  key: types.number(1.4, {range: [0, 6], ...fine}),
  shadow: types.number(0.34, {range: [0, 1], ...fine}),
})
const wordmark = sheet.object('Page / Wordmark', {
  text: types.string('Tacet'),
  size: types.number(37, {range: [5, 60]}),
  tracking: types.number(-0.07, {range: [-0.15, 0.5], ...fine}),
  y: types.number(-1, {range: [-60, 60]}),
  color: types.rgba({r: 0.11, g: 0.11, b: 0.12, a: 1}),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})
const details = sheet.object('Page / Details', {
  headline: types.string('Hear nothing else.'),
  text: types.string(
    'Tacet takes the room away and leaves the record. Forty hours on a charge.',
  ),
  price: types.string('From £449'),
  opacity: types.number(1, {range: [0, 1], ...fine}),
})

const renderer = new WebGLRenderer({canvas, alpha: true, antialias: true})
renderer.toneMapping = NeutralToneMapping
const scene = new Scene()
scene.environment = createSoftboxEnvironment(renderer, {
  room: '#8d8d93',
  panels: [
    {position: [0, 9, 1], size: [12, 7], power: 5},
    {position: [-9, 2, 4], size: [3, 10], power: 9},
    {position: [9, 1, 2], size: [2, 11], power: 6},
    {position: [2, -8, 4], size: [12, 3], power: 0.9},
    // Black cards: without something dark to reflect, metal looks like plastic.
    {position: [-5, 0, 8], size: [3, 14], power: 0.02},
    {position: [6, 1, 7], size: [3, 14], power: 0.02},
  ],
})
const key = new DirectionalLight(0xffffff, 1)
key.position.set(-3, 5, 5)
scene.add(key)

const {group, cups, materials} = createHeadphones()
scene.add(group)

const shadow = new Mesh(
  new PlaneGeometry(4.4, 1),
  new MeshBasicMaterial({
    map: createShadowTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }),
)
shadow.position.set(0, -1.62, 0)
scene.add(shadow)

const camera = new PerspectiveCamera(24, 1, 0.1, 100)
const fitCamera = createSafeAreaCamera(shell, [camera])

wordmark.onValuesChange((v) => {
  const element = $('.wordmark')
  element.textContent = v.text
  element.style.setProperty('--size', String(v.size))
  element.style.setProperty('--tracking', String(v.tracking))
  element.style.setProperty('--y', String(v.y))
  element.style.setProperty('--ink', v.color.toString())
  element.style.setProperty('--opacity', String(v.opacity))
})
details.onValuesChange((v) => {
  $('.foot h2').textContent = v.headline
  $('.foot p').textContent = v.text
  $('.price').textContent = v.price
  $('.foot').style.setProperty('--details', String(v.opacity))
})

// A transaction is one step in Studio's undo history, just like a drag.
const swatches = finishes.map(({name, color, fabric}) => {
  const button = document.createElement('button')
  button.className = 'swatch'
  button.style.setProperty('--color', color)
  button.setAttribute('aria-label', name)
  button.addEventListener('click', () => {
    studio.transaction(({set}) => {
      set(product.props.finish.shell, hex(color))
      set(product.props.finish.knit, hex(fabric))
    })
    studio.setSelection([product])
  })
  $('.swatches').appendChild(button)
  return {button, shell: hex(color)}
})
product.onValuesChange(({finish}) => {
  for (const {
    button,
    shell: {r, g, b},
  } of swatches) {
    const isOn =
      Math.abs(finish.shell.r - r) +
        Math.abs(finish.shell.g - g) +
        Math.abs(finish.shell.b - b) <
      0.01
    button.setAttribute('aria-pressed', String(isOn))
  }
})

const radians = Math.PI / 180
loop((seconds) => {
  const {finish, ...pose} = product.value
  const view = cameraObject.value
  const {turn, softbox, key: keyPower, shadow: shade} = light.value

  materials.shell.color.setStyle(finish.shell.toString())
  materials.shell.roughness = finish.roughness
  materials.fabric.color.setStyle(finish.knit.toString())
  materials.fabric.sheenColor.copy(materials.fabric.color)

  const hover = prefersReducedMotion ? 0 : Math.sin(seconds * 1.1) * pose.hover
  group.position.set(pose.x, pose.y + hover, 0)
  group.rotation.set(
    pose.tilt * radians,
    pose.turn * radians,
    pose.roll * radians,
  )
  for (const {pivot, side} of cups) {
    pivot.rotation.y = -side * pose.fold * radians
  }

  scene.environmentIntensity = softbox
  scene.environmentRotation.y = turn * radians
  key.intensity = keyPower
  shadow.material.opacity = shade * (1 - hover * 2)
  shadow.position.x = pose.x

  camera.fov = view.lens
  camera.position.set(view.side, view.height, view.distance)
  camera.lookAt(view.side * 0.4, view.height * 0.6, 0)
  fitCamera()
  camera.updateProjectionMatrix()

  fitRenderer(renderer)
  renderer.render(scene, camera)
})

function createShadowTexture() {
  const source = document.createElement('canvas')
  source.width = 512
  source.height = 128
  const context = source.getContext('2d')!
  context.scale(1, 0.25)
  const gradient = context.createRadialGradient(256, 256, 0, 256, 256, 256)
  gradient.addColorStop(0, 'rgba(20, 20, 28, 1)')
  gradient.addColorStop(0.45, 'rgba(20, 20, 28, 0.42)')
  gradient.addColorStop(1, 'rgba(20, 20, 28, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 512, 512)
  return new CanvasTexture(source)
}

void addPlayback(shell, sheet)
