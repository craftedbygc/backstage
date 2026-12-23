import {getProject, onChange} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {
  autoAddObjects,
  configureBackstageThreejs,
} from '@unseenco/backstage/threejs'
import type {PerspectiveCamera} from 'three'
import {MathUtils, NeutralToneMapping, VSMShadowMap, WebGLRenderer} from 'three'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade, applyText, colour, num, textProps} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'
import {createLamp, createRoom, orbitCamera, rooms} from './scene'
import state from './state.json'

/**
 * Shared objects: there is one lamp, on two sheets. Its values are shared, so a
 * change in one scene shows in both, apart from the props in `local`. Those are
 * what switches it on in one scene only.
 *
 * It is one Three.js object as well. Backstage gives it the values of the scene
 * that is being rendered, so it can move from one to the other in every frame.
 */
studio.initialize(demoStudio('Shared objects', httpVersionsProvider))

configureBackstageThreejs({
  materials: 'separate',
  autoAddObject: {exclude: {rendering: ['renderOrder'], light: ['shadow']}},
})

const canvas = document.createElement('canvas')
const shell = mountDemoShell({
  studio,
  canvas,
  title: 'Shared objects',
  description:
    'One lamp, two scenes. Change the colour of <strong>Enamel</strong> and both follow. Right-click a prop and pick <strong>Override on this sheet</strong> to change it in one.',
  breakout: 0.35,
  markup: rooms
    .map(
      ({name}) =>
        `<div class="label" data-room="${name}"><h2></h2><p></p></div>`,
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

const project = getProject('Shared objects', {state})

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

const lamp = createLamp()

const views = rooms.map((design) => {
  const {name} = design
  const sheet = project.sheet(name)
  const room = createRoom(design, environment)

  // What is in one scene only is on its sheet only.
  autoAddObjects(room.scene, sheet, {namespace: 'Room / '})
  // The lamp is on both sheets. Its glow is the scene's own.
  autoAddObjects(lamp, sheet, {
    includeRoot: true,
    shared: {local: ['light', 'material.emissiveIntensity']},
  })

  const view = {...room, zoom: 1}
  sheet
    .object('Camera', {
      angle: num(0, -180, 180, 'angle around'),
      height: num(12, -5, 85, 'height angle'),
      distance: num(13, 4, 24),
      lookAt: num(1.55, -1, 4, 'look at height'),
      zoom: num(1, 0.3, 4),
    })
    .onValuesChange((v) => {
      view.zoom = v.zoom
      orbitCamera(room.camera, v)
    })
  sheet
    .object('Backdrop', {
      color: colour(design.wall),
      haze: num(28, 14, 60, 'haze distance'),
    })
    .onValuesChange((v) => {
      const fog = room.scene.fog as any
      applyColor(room.scene.background as any, v.color)
      applyColor(fog.color, v.color)
      fog.far = v.haze
    })

  const label = shell.stage.querySelector(`[data-room="${name}"]`)!
  for (const [key, selector, text, weight, tracking] of [
    ['Title', 'h2', design.title, 600, -0.035],
    ['Subtitle', 'p', design.subtitle, 450, -0.005],
  ] as const) {
    const element = label.querySelector<HTMLElement>(selector)!
    sheet
      .object(key, {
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
  return {...view, sheet, view}
})
const [day, night] = views
addGrade(shell, day.sheet)

type Rect = {x: number; y: number; width: number; height: number}

/** Fills `rect` of the canvas, with the subject in the middle of `free`. */
function fit(camera: PerspectiveCamera, rect: Rect, free: Rect, zoom: number) {
  const middle = (r: Rect) => [r.x + r.width / 2, r.y + r.height / 2]
  const [x, y] = middle(rect)
  const [freeX, freeY] = middle(free)
  // Room for a square around the lamp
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
  views.forEach(({scene, camera, view}, i) => {
    const rect: Rect = isPortrait
      ? {x: 0, y: i * cut, width, height: i ? height - cut : cut}
      : {x: i * cut, y: 0, width: i ? width - cut : cut, height}
    const half: Rect = isPortrait
      ? {...free, y: i ? cut : free.y, height: free.height / 2}
      : {...free, x: i ? cut : free.x, width: free.width / 2}
    fit(camera, rect, half, view.zoom)
    const bottom = height - rect.y - rect.height
    renderer.setViewport(rect.x, bottom, rect.width, rect.height)
    renderer.setScissor(rect.x, bottom, rect.width, rect.height)
    scene.add(lamp)
    renderer.render(scene, camera)
  })
})

// One playhead for both scenes.
onChange(day.sheet.sequence.pointer.position, (position) => {
  night.sheet.sequence.position = position
})
void addPlayback(shell, day.sheet, {loop: true, still: 4})
