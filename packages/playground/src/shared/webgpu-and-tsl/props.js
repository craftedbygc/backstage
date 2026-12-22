import {types} from '@unseenco/backstage'
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  BackSide,
  BoxGeometry,
  CineonToneMapping,
  Color,
  LinearToneMapping,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  NoToneMapping,
  PMREMGenerator,
  ReinhardToneMapping,
  Scene,
  SphereGeometry,
  TorusGeometry,
} from 'three/webgpu'
import {uniform} from 'three/tsl'
import {applyText, colour, num, textProps} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'

/**
 * Everything a person would change about the liquid that is not already a
 * uniform of its own: how it moves, how rough it is, the colours of its film,
 * the room behind it and the light on it. Every default is what the demo was
 * designed with.
 */

/** Uniform nodes the liquid's shader reads. The keys are the prop names. */
export const createSurface = () => ({
  speed: uniform(1),
  driftX: uniform(0),
  driftY: uniform(0.16),
  driftZ: uniform(0.11),
  rippleSpeed: uniform(3),
  warp: uniform(0.9),
  warpScale: uniform(0.7),
  rippleScale: uniform(3.4),
  rippleWarp: uniform(2),
  redShift: uniform(0),
  greenShift: uniform(0.33),
  blueShift: uniform(0.67),
  contrast: uniform(0.5),
  gain: uniform(0.9),
  lift: uniform(0.1),
  filmCentre: uniform(0.35),
  filmSpread: uniform(1.5),
  glowFalloff: uniform(3),
})

/** One object whose numbers are written straight into uniform nodes. */
function bindUniforms(sheet, name, nodes, table) {
  const object = sheet.object(
    name,
    Object.fromEntries(
      table.map(([key, value, min, max, label]) => [
        key,
        num(value, min, max, label),
      ]),
    ),
  )
  object.onValuesChange((v) => {
    for (const [key] of table) nodes[key].value = v[key]
  })
}

export function addSurfaceObjects(sheet, surface) {
  bindUniforms(sheet, 'Liquid / Motion', surface, [
    ['speed', 1, 0, 5],
    ['driftX', 0, -1, 1, 'drift x'],
    ['driftY', 0.16, -1, 1, 'drift y'],
    ['driftZ', 0.11, -1, 1, 'drift z'],
    ['rippleSpeed', 3, 0, 10, 'ripple speed ×'],
  ])
  bindUniforms(sheet, 'Liquid / Noise', surface, [
    ['warp', 0.9, 0, 3],
    ['warpScale', 0.7, 0.1, 3, 'warp scale'],
    ['rippleScale', 3.4, 0.5, 10, 'ripple scale'],
    ['rippleWarp', 2, 0, 6, 'ripple warp'],
  ])
  bindUniforms(sheet, 'Liquid / Film', surface, [
    ['redShift', 0, -1, 2, 'red shift'],
    ['greenShift', 0.33, -1, 2, 'green shift'],
    ['blueShift', 0.67, -1, 2, 'blue shift'],
    ['contrast', 0.5, 0, 0.6],
    ['gain', 0.9, 0, 2],
    ['lift', 0.1, 0, 1],
    ['filmCentre', 0.35, 0, 1, 'film at centre'],
    ['filmSpread', 1.5, 0, 4, 'film toward edges'],
    ['glowFalloff', 3, 0.5, 8, 'glow falloff'],
  ])
}

/** The room behind: one pool of light, dithered because a glow this dark bands. */
export function createBackground() {
  return {
    glow: uniform(new Color(0x15171d)),
    base: uniform(new Color(0x040405)),
    x: uniform(0.5),
    y: uniform(0.4),
    width: uniform(1.5),
    height: uniform(1.2),
    falloff: uniform(2),
    grain: uniform(0.003),
  }
}

export function addBackgroundObject(sheet, background) {
  const object = sheet.object('Page / Background', {
    glow: colour('#15171d'),
    base: colour('#040405'),
    x: num(0.5, -0.5, 1.5, 'pool x'),
    y: num(0.4, -0.5, 1.5, 'pool y'),
    width: num(1.5, 0.2, 5, 'pool narrowness'),
    height: num(1.2, 0.2, 5, 'pool flatness'),
    falloff: num(2, 0.3, 8),
    grain: num(0.003, 0, 0.1),
  })
  object.onValuesChange((v) => {
    applyColor(background.glow.value, v.glow)
    applyColor(background.base.value, v.base)
    for (const key of ['x', 'y', 'width', 'height', 'falloff', 'grain']) {
      background[key].value = v[key]
    }
  })
}

const tones = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  filmic: CineonToneMapping,
  reinhard: ReinhardToneMapping,
  linear: LinearToneMapping,
  none: NoToneMapping,
}

export function addLookObject(sheet, renderer) {
  sheet
    .object('Look', {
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
    })
    .onValuesChange((v) => {
      renderer.toneMappingExposure = v.exposure
      renderer.toneMapping = tones[v.tone]
    })
}

/** Softboxes in a black room: metal is only as good as what it reflects. */
const softboxes = [
  ['Key', [-7, 4, 5], [5, 9], 4.5, '#ffffff'],
  ['Strip', [8, 2, 2], [2, 12], 7, '#ffffff'],
  ['Top', [0, 9, 1], [12, 4], 5, '#ffffff'],
  ['Floor', [2, -8, 3], [10, 2.5], 1.6, '#ffd9b8'],
  ['Back', [0, 2, -9], [14, 1.6], 5, '#c9dcff'],
]
// Narrow black cards, for the dark lines that make metal look like metal.
const cards = [
  [[2.2, 0, 9], [1.4, 14], 0.01],
  [[-3.4, 0, 8], [0.7, 14], 0.01],
  [[-9, 0, -1], [3, 14], 0.01],
]

const hex = ({r, g, b}) =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

function drawRoom(renderer, room, panels) {
  const scene = new Scene()
  scene.add(
    new Mesh(
      new SphereGeometry(20, 32, 16),
      new MeshBasicMaterial({color: room, side: BackSide}),
    ),
  )
  for (const [position, size, power, tint = '#ffffff'] of panels) {
    const panel = new Mesh(
      new BoxGeometry(...size, 0.1),
      new MeshBasicMaterial({color: new Color(tint).multiplyScalar(power)}),
    )
    panel.position.set(...position)
    panel.lookAt(0, 0, 0)
    scene.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const {texture} = generator.fromScene(scene, 0.015)
  generator.dispose()
  return texture
}

/**
 * The studio's light as an environment map, drawn again when a softbox or the
 * room changes. `studio` holds its intensity and turn, which cost nothing.
 */
export function addStudioLight(sheet, renderer, scene) {
  const room = sheet.object('Studio light', {
    room: colour('#4a5266', 1, 'room colour'),
    intensity: num(1, 0, 4),
    turn: num(0, -180, 180),
  })
  const boxes = softboxes.map(([name, [x, y, z], , power, color]) =>
    sheet.object(`Studio light / ${name}`, {
      color: colour(color),
      power: num(power, 0, 30),
      size: num(1, 0.2, 3, 'size ×'),
      x: num(x, -14, 14),
      y: num(y, -14, 14),
      z: num(z, -14, 14),
    }),
  )
  let drawn = ''
  const redraw = () => {
    const v = boxes.map((box) => box.value)
    const colourOfRoom = hex(room.value.room)
    const key = JSON.stringify([
      colourOfRoom,
      v.map((b) => [hex(b.color), b.power, b.size, b.x, b.y, b.z]),
    ])
    if (key === drawn) return
    drawn = key
    scene.environment?.dispose()
    scene.environment = drawRoom(renderer, colourOfRoom, [
      ...v.map((b, i) => [
        [b.x, b.y, b.z],
        [softboxes[i][2][0] * b.size, softboxes[i][2][1] * b.size],
        b.power,
        hex(b.color),
      ]),
      ...cards,
    ])
  }
  redraw()
  const degrees = Math.PI / 180
  return () => {
    redraw()
    scene.environmentIntensity = room.value.intensity
    scene.environmentRotation.y = room.value.turn * degrees
  }
}

/** The torus is rebuilt when its shape changes, and not before. */
export function addRingShape(sheet, ring, scene) {
  let built = '3.4/0.4'
  sheet
    .object('Ring / Shape', {
      radius: num(3.4, 0.5, 6),
      tube: num(0.4, 0.05, 1.6),
    })
    .onValuesChange((v) => {
      const key = `${v.radius}/${v.tube}`
      if (key === built) return
      built = key
      ring.geometry.dispose()
      ring.geometry = new TorusGeometry(v.radius, v.tube, 96, 420)
    })

  // More rings, each tipped a little further and a little bigger.
  const copies = sheet.object('Ring / Copies', {
    count: num(1, 1, 8),
    tiltStep: num(25, -90, 90, 'tilt step ° (copies)'),
    spinStep: num(0, -90, 90, 'spin step ° (copies)'),
    grow: num(0.25, -0.5, 1, 'grow (copies)'),
  })
  const extra = []
  return () => {
    const {count, tiltStep, spinStep, grow} = copies.value
    const wanted = Math.round(count) - 1
    while (extra.length < wanted) {
      const clone = new Mesh(ring.geometry, ring.material)
      clone.name = `Ring ${extra.length + 2}`
      extra.push(clone)
      scene.add(clone)
    }
    extra.forEach((clone, i) => {
      clone.visible = i < wanted
      clone.geometry = ring.geometry
      const n = i + 1
      clone.rotation.set(
        ring.rotation.x + (n * tiltStep * Math.PI) / 180,
        ring.rotation.y + (n * spinStep * Math.PI) / 180,
        ring.rotation.z,
      )
      clone.scale.copy(ring.scale).multiplyScalar(1 + n * grow)
      clone.position.copy(ring.position)
    })
  }
}

/** Small copies of the orb, in orbit round it. None until `count` is raised. */
export function addSatellites(sheet, orb, scene) {
  const object = sheet.object('Orb / Satellites', {
    count: num(0, 0, 12),
    orbit: num(5.2, 2.2, 9, 'orbit (count > 0)'),
    size: num(0.35, 0.05, 1.2, 'size (count > 0)'),
    speed: num(30, -180, 180, 'speed °/s (count > 0)'),
    tilt: num(20, -90, 90, 'tilt ° (count > 0)'),
  })
  const moons = []
  return (seconds) => {
    const {count, orbit, size, speed, tilt} = object.value
    const wanted = Math.round(count)
    while (moons.length < wanted) {
      const moon = new Mesh(orb.geometry, orb.material)
      moon.name = `Satellite ${moons.length + 1}`
      moons.push(moon)
      scene.add(moon)
    }
    moons.forEach((moon, i) => {
      moon.visible = i < wanted
      const angle =
        (i / wanted) * Math.PI * 2 + (seconds * speed * Math.PI) / 180
      const lean = (tilt * Math.PI) / 180
      moon.position.set(
        Math.cos(angle) * orbit,
        Math.sin(angle) * orbit * Math.sin(lean),
        Math.sin(angle) * orbit * Math.cos(lean),
      )
      moon.scale.setScalar(size)
    })
  }
}

/** Copy the page can have: empty until someone writes it, so nothing is there at first. */
export const pageMarkup = `<div class="copy"><h2></h2><p></p></div>`
export const pageCss = `
.copy {
  position: absolute;
  left: 5cqw;
  bottom: 9cqh;
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  max-width: 55cqw;
  color: #f4f4f6;
  pointer-events: none;
}
.copy h2 { margin: 0; font-size: calc(clamp(24px, 5cqw, 72px) * var(--size, 1)); }
.copy p { margin: 0; font-size: calc(clamp(12px, 1.4cqw, 18px) * var(--size, 1)); text-wrap: pretty; }
`

export function addPageText(shell, sheet) {
  for (const [name, selector, design] of [
    [
      'Headline',
      '.copy h2',
      {text: '', color: '#f4f4f6', weight: 600, tracking: -0.03, leading: 1.05},
    ],
    [
      'Subline',
      '.copy p',
      {text: '', color: '#a6a8b2', weight: 400, leading: 1.4},
    ],
  ]) {
    const element = shell.stage.querySelector(selector)
    sheet
      .object(`Page / ${name}`, textProps(design))
      .onValuesChange((v) => applyText(element, v))
  }
}
