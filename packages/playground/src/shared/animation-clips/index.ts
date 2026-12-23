import {getProject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import type {PerspectiveCamera} from 'three'
import {MathUtils, NeutralToneMapping, VSMShadowMap, WebGLRenderer} from 'three'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade, applyText, colour, num, textProps} from '../../kit/props'
import {
  applyColor,
  applyLight,
  applyMaterial,
  lightProps,
  materialProps,
} from '../../kit/threeProps'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createStudy, orbitCamera, studies} from './scene'
import state from './state.json'

/**
 * Animation clips: the `Moves` sheet holds four animations that nothing on the
 * page shows directly. The objects on `Page` play them as clips, so a keyframe
 * changed in a move changes everywhere it plays.
 *
 * A clip matches props by name. That is all a move and what plays it have to
 * share, so both are made from the same function here.
 */
studio.initialize(demoStudio('Animation clips', httpVersionsProvider))

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Animation clips',
  description:
    'Both cameras play <strong>Moves / Orbit</strong>. Double-click a clip to edit its keyframes and both scenes follow, or drag, stretch and loop the clips under <strong>Stones / Camera</strong>.',
  breakout: 0.35,
  markup: studies
    .map(
      ({name}) =>
        `<div class="label" data-study="${name}"><h2></h2><p></p></div>`,
    )
    .join(''),
  css: `
    .pg-stage { container-type: size; }
    .label {
      position: absolute;
      top: 3cqh;
      width: 50%;
      text-align: center;
      pointer-events: none;
    }
    .label:nth-child(2) { left: 50%; }
    .label h2, .label p { margin: 0; }
    .label h2 { font-size: calc(clamp(18px, 3.4cqw, 34px) * var(--size, 1)); }
    .label p {
      margin-top: 4px;
      padding: 0 12px;
      font-size: calc(clamp(11px, 1.5cqw, 15px) * var(--size, 1));
    }
    @container (max-aspect-ratio: 1) {
      .label { width: 100%; }
      .label:nth-child(2) { left: 0; top: 53cqh; }
    }
  `,
})

const project = getProject('Animation clips', {state})

// --- The moves -------------------------------------------------------------

const cameraProps = () => ({
  angle: num(-30, -360, 360, 'angle around'),
  height: num(16, -5, 85, 'height angle'),
  distance: num(12, 3, 24),
  roll: num(0, -45, 45),
})
const entranceProps = () => ({
  lift: num(0, -6, 6),
  turn: num(0, -360, 360),
  scale: num(1, 0, 3),
})

const moves = project.sheet('Moves')
moves.object('Orbit', cameraProps())
moves.object('Drift', cameraProps())
moves.object('Arrive', entranceProps())
moves.object('Leave', entranceProps())

// --- The two scenes that play them -----------------------------------------

const page = project.sheet('Page')

const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
})
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = VSMShadowMap
renderer.setScissorTest(true)
const environment = createSoftboxEnvironment(renderer, {
  room: '#8a8078',
  panels: [
    {position: [-8, 6, 4], size: [4, 10], power: 4, color: '#fff0de'},
    {position: [8, 4, 2], size: [2, 10], power: 2.5, color: '#dfe8ff'},
    {position: [0, 10, 0], size: [10, 6], power: 2},
  ],
})

const views = studies.map((design) => {
  const study = createStudy(design, environment)
  const {name} = design

  const view = {...study, targetY: 1.2, zoom: 1}
  page
    .object(`${name} / Camera`, {
      ...cameraProps(),
      lookAt: num(1.2, -1, 4, 'look at height'),
      zoom: num(1, 0.3, 4),
    })
    .onValuesChange((v) => {
      view.zoom = v.zoom
      view.targetY = v.lookAt
      orbitCamera(study.camera, v, v.lookAt)
    })

  for (const piece of study.pieces) {
    const {x, y, z} = piece.place.position
    page
      .object(`${name} / ${piece.name}`, {
        ...entranceProps(),
        x: num(x, -5, 5),
        y: num(y, -2, 6),
        z: num(z, -5, 5),
        ...materialProps(piece.mesh.material),
      })
      .onValuesChange((v) => {
        piece.place.position.set(v.x, v.y, v.z)
        piece.mesh.position.y = v.lift
        piece.mesh.rotation.y = MathUtils.degToRad(v.turn)
        // A mesh at 0 has no normal matrix
        piece.mesh.scale.setScalar(Math.max(v.scale, 0.0001))
        applyMaterial(piece.mesh.material, v)
      })
  }

  page
    .object(`${name} / Light`, lightProps(study.key))
    .onValuesChange((v) => applyLight(study.key, v))
  page
    .object(`${name} / Backdrop`, {
      color: colour(design.background),
      haze: num(30, 14, 60, 'haze distance'),
    })
    .onValuesChange((v) => {
      applyColor(study.scene.background as any, v.color)
      applyColor(study.floor.material.color, v.color)
      const fog = study.scene.fog as any
      applyColor(fog.color, v.color)
      fog.far = v.haze
    })

  const label = shell.stage.querySelector(`[data-study="${name}"]`)!
  for (const [key, selector, text, weight, tracking] of [
    ['Title', 'h2', design.title, 600, -0.035],
    ['Subtitle', 'p', design.subtitle, 450, -0.005],
  ] as const) {
    const element = label.querySelector<HTMLElement>(selector)!
    page
      .object(`${name} / ${key}`, {
        ...textProps({
          text,
          weight,
          tracking,
          leading: 1.25,
          color: design.ink,
          alpha: key === 'Title' ? 1 : 0.75,
        }),
      })
      .onValuesChange((v) => applyText(element, v))
  }
  return view
})
addGrade(shell, page)

type Rect = {x: number; y: number; width: number; height: number}

/** Fills `rect` of the canvas, with the subject in the middle of `free`. */
function fit(camera: PerspectiveCamera, rect: Rect, free: Rect, zoom: number) {
  const middle = (r: Rect) => [r.x + r.width / 2, r.y + r.height / 2]
  const [x, y] = middle(rect)
  const [freeX, freeY] = middle(free)
  // Room for a square around the sculpture
  const size = Math.max(1, Math.min(free.width, free.height)) * zoom
  camera.fov = MathUtils.radToDeg(
    2 *
      Math.atan((Math.tan(MathUtils.degToRad(16)) * rect.height) / (size || 1)),
  )
  camera.aspect = rect.width / rect.height
  camera.setViewOffset(
    rect.width,
    rect.height,
    x - freeX,
    y - freeY,
    rect.width,
    rect.height,
  )
}

let drawnSize = ''
requestAnimationFrame(function render() {
  requestAnimationFrame(render)
  const [width, height] = [canvas.clientWidth, canvas.clientHeight]
  if (width === 0 || height === 0) return
  if (`${width}x${height}` !== drawnSize) {
    drawnSize = `${width}x${height}`
    renderer.setSize(width, height, false)
  }

  // Split through the middle of what Studio leaves free.
  const free = shell.freeArea()
  const isPortrait = free.width < free.height
  const cut = Math.round(
    isPortrait ? free.y + free.height / 2 : free.x + free.width / 2,
  )
  views.forEach(({scene, camera, zoom}, i) => {
    const rect: Rect = isPortrait
      ? {x: 0, y: i * cut, width, height: i ? height - cut : cut}
      : {x: i * cut, y: 0, width: i ? width - cut : cut, height}
    const half: Rect = isPortrait
      ? {...free, y: i ? cut : free.y, height: free.height / 2}
      : {...free, x: i ? cut : free.x, width: free.width / 2}
    fit(camera, rect, half, zoom)
    const bottom = height - rect.y - rect.height
    renderer.setViewport(rect.x, bottom, rect.width, rect.height)
    renderer.setScissor(rect.x, bottom, rect.width, rect.height)
    renderer.render(scene, camera)
  })
})

void addPlayback(shell, page, {loop: true, still: 6})
