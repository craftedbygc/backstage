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
import {
  addGrade,
  applyPlace,
  applyText,
  colour,
  hexToRgba,
  num,
  placeProps,
  setVars,
  textProps,
} from '../../kit/props'
import {createSafeAreaCamera, fitRenderer} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {
  applyColor,
  applyLight,
  applyMaterial,
  lightProps,
  materialProps,
} from '../../kit/threeProps'
import {createHeadphones} from './headphones'
import {backdrop, css, finishes, markup} from './scene'
import state from './state.json'

/**
 * A product page. The canvas is transparent and sits between two layers of
 * DOM: the wordmark behind the headphones, the copy in front.
 *
 * The props are written by hand rather than with `autoAddObject()`: they are
 * the things a designer would ask for, not every field of every mesh.
 */
studio.initialize(demoStudio('Product hero', httpVersionsProvider))

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  title: 'Product hero',
  description:
    'Select <strong>Headphones</strong> to turn or fold them, and <strong>Shell</strong> to repaint them. The colour dots on the page set the same props.',
  backdrop,
  breakout: 0.22,
  markup,
  css,
})
shell.page.appendChild(canvas)
const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!

const project = getProject('Product hero', {state})
const sheet = project.sheet('Hero')

// One object for each thing you would point at on the page. What the camera, the
// light and every line of text can do is on it, so a person or an AI agent can
// turn this into another product's page without touching the code.
const product = sheet.object('Headphones', {
  turn: num(-28, -360, 360),
  tilt: num(6, -90, 90),
  roll: num(-7, -90, 90),
  fold: num(8, 0, 90),
  x: num(0, -3, 3),
  y: num(0, -3, 3),
  z: num(0, -6, 6),
  scale: num(1, 0, 3),
  spin: num(0, -180, 180, 'spin °/s'),
  hover: num(0.03, 0, 0.3),
  cups: types.compound({
    size: num(1, 0.4, 2),
    depth: num(1, 0.2, 4),
    cushion: num(1, 0.2, 3),
  }),
})

const {group, cups, materials} = createHeadphones()
const parts = {
  Shell: materials.shell,
  Cushions: materials.fabric,
  Steel: materials.steel,
  Trim: materials.dark,
}
const partObjects = Object.entries(parts).map(([name, material]) => {
  const object = sheet.object(`Headphones / ${name}`, materialProps(material))
  object.onValuesChange((v) => {
    applyMaterial(material, v)
    // Fabric catches the light in its own colour.
    if (material === materials.fabric) material.sheenColor.copy(material.color)
  })
  return object
})
const [shellObject, cushionObject] = partObjects

const cameraObject = sheet.object('Camera', {
  distance: num(8.9, 1, 20),
  height: num(0.1, -5, 5),
  side: num(0, -5, 5),
  orbit: num(0, -180, 180),
  roll: num(0, -180, 180),
  lens: num(24, 8, 90, 'field of view'),
})

const key = new DirectionalLight(0xffffff, 1.4)
key.position.set(-3, 5, 5)
const rim = new DirectionalLight(0xff5a2a, 0)
rim.position.set(4, 2, -5)
const light = sheet.object('Studio light', {
  turn: num(0, -180, 180),
  softbox: num(0.82, 0, 3),
  exposure: num(1, 0, 4),
  shadow: num(0.34, 0, 1),
  shadowSize: num(1, 0.2, 3),
  shadowColor: colour('#4f4f5d'),
})
for (const [name, lamp] of [
  ['Key', key],
  ['Rim', rim],
] as const) {
  sheet
    .object(`Studio light / ${name}`, lightProps(lamp))
    .onValuesChange((v) => applyLight(lamp, v))
}

const wall = sheet.object('Page / Wall', {
  top: colour('#f3f3f5'),
  bottom: colour('#dfdfe4'),
  spot: colour('#ffffff'),
  spotX: num(50, 0, 100),
  spotY: num(42, 0, 100),
})
const nav = sheet.object('Page / Navigation', {
  logo: types.string('Tacet'),
  links: types.string('Overview, Sound, Specs, Compare', {
    label: 'links (comma separated)',
  }),
  ink: colour('#1d1d1f'),
  linkColor: colour('#55555b'),
  button: types.compound({
    text: types.string('Buy'),
    color: colour('#1d1d1f'),
    ink: colour('#ffffff'),
    radius: num(99, 0, 99),
  }),
  ...placeProps(),
})
const wordmark = sheet.object(
  'Page / Wordmark',
  textProps({
    text: 'Tacet',
    color: '#1c1c1f',
    weight: 700,
    tracking: -0.07,
    leading: 0.8,
  }),
)
const details = sheet.object('Page / Details', {
  opacity: num(1, 0, 1),
})
const headline = sheet.object(
  'Page / Headline',
  textProps({
    text: 'Hear nothing else.',
    color: '#1d1d1f',
    weight: 600,
    tracking: -0.035,
    leading: 1.05,
  }),
)
const copy = sheet.object(
  'Page / Copy',
  textProps({
    text: 'Tacet takes the room away and leaves the record. Forty hours on a charge.',
    color: '#55555b',
    weight: 400,
    leading: 1.4,
  }),
)
const price = sheet.object(
  'Page / Price',
  textProps({text: 'From £449', color: '#1d1d1f', weight: 500, leading: 1.2}),
)
addGrade(shell, sheet)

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
scene.add(key, rim, group)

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

for (const [object, selector] of [
  [headline, '.foot h2'],
  [copy, '.foot p'],
  [price, '.price'],
] as const) {
  const element = $(selector)
  object.onValuesChange((v) => applyText(element, v))
}
wordmark.onValuesChange((v) => applyText($('.wordmark'), {...v, y: v.y - 1}))
details.onValuesChange((v) => {
  $('.foot').style.setProperty('--details', String(v.opacity))
})
wall.onValuesChange((v) => {
  setVars($('.wall'), {
    '--top': v.top,
    '--bottom': v.bottom,
    '--spot': v.spot,
    '--spot-edge': `rgb(from ${v.spot} r g b / 0)`,
    '--spot-x': `${v.spotX}%`,
    '--spot-y': `${v.spotY}%`,
  })
})
nav.onValuesChange((v) => {
  const element = $('.site nav')
  $('.logo').textContent = v.logo
  $('.links').replaceChildren(
    ...v.links.split(',').map((name) => {
      const link = document.createElement('span')
      link.textContent = name.trim()
      return link
    }),
  )
  $('.buy').textContent = v.button.text
  setVars(element, {
    '--ink': v.ink,
    '--quiet': v.linkColor,
    '--button': v.button.color,
    '--button-ink': v.button.ink,
    '--corner': `${v.button.radius}px`,
  })
  applyPlace(element, v)
})

// A transaction is one step in Studio's undo history, just like a drag.
const swatches = finishes.map(({name, color, fabric}) => {
  const button = document.createElement('button')
  button.className = 'swatch'
  button.style.setProperty('--color', color)
  button.setAttribute('aria-label', name)
  button.addEventListener('click', () => {
    studio.transaction(({set}) => {
      set(shellObject.props.color, hexToRgba(color))
      set(cushionObject.props.color, hexToRgba(fabric))
    })
    studio.setSelection([shellObject])
  })
  $('.swatches').appendChild(button)
  return {button, shell: hexToRgba(color)}
})
shellObject.onValuesChange(({color}) => {
  for (const {
    button,
    shell: {r, g, b},
  } of swatches) {
    const isOn =
      Math.abs(color.r - r) + Math.abs(color.g - g) + Math.abs(color.b - b) <
      0.01
    button.setAttribute('aria-pressed', String(isOn))
  }
})

const radians = Math.PI / 180
let spun = 0
loop((seconds, delta) => {
  const pose = product.value
  const view = cameraObject.value
  const studioLight = light.value

  const hover = prefersReducedMotion ? 0 : Math.sin(seconds * 1.1) * pose.hover
  spun = pose.spin && !prefersReducedMotion ? spun + pose.spin * delta : 0
  group.position.set(pose.x, pose.y + hover, pose.z)
  group.rotation.set(
    pose.tilt * radians,
    (pose.turn + spun) * radians,
    pose.roll * radians,
  )
  group.scale.setScalar(pose.scale)
  for (const {pivot, side, body, cushion} of cups) {
    pivot.rotation.y = -side * pose.fold * radians
    pivot.scale.setScalar(pose.cups.size)
    body.scale.z = pose.cups.depth
    cushion.scale.z = pose.cups.cushion
  }

  renderer.toneMappingExposure = studioLight.exposure
  scene.environmentIntensity = studioLight.softbox
  scene.environmentRotation.y = studioLight.turn * radians
  applyColor(shadow.material.color, studioLight.shadowColor)
  shadow.material.opacity = studioLight.shadow * (1 - hover * 2)
  shadow.position.x = pose.x
  shadow.scale.setScalar(studioLight.shadowSize * pose.scale)

  camera.fov = view.lens
  camera.position
    .set(view.side, view.height, view.distance)
    .applyAxisAngle(camera.up, view.orbit * radians)
  camera.lookAt(view.side * 0.4, view.height * 0.6, 0)
  camera.rotateZ(view.roll * radians)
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
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)')
  gradient.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)')
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 512, 512)
  return new CanvasTexture(source)
}

void addPlayback(shell, sheet)
