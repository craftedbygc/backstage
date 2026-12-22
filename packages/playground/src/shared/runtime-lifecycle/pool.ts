import {types} from '@unseenco/backstage'
import type {IProject} from '@unseenco/backstage'
import type {DemoShell} from '../../kit/demoShell'
import type {UniformValue} from '../../kit/gl'
import {
  addGrade,
  applyTextStyle,
  colour,
  num,
  setVars,
  textStyleProps,
} from '../../kit/props'

const rgb = (r: number, g: number, b: number) => types.rgba({r, g, b, a: 1})
const radians = Math.PI / 180

/**
 * Everything but the droplets: the metal they are made of, the room around them
 * and the type on the page. It has a sheet of its own, so unloading Mercury or
 * Ember leaves it alone. Returns the uniforms for this frame.
 */
export function loadPool(project: IProject, shell: DemoShell) {
  const sheet = project.sheet('Pool')
  const metal = sheet.object('Metal', {
    tension: num(8, 2, 20),
    swell: num(0.022, 0, 0.15),
    swellScale: num(1, 0.2, 5),
    speed: num(1, 0, 6),
    reflections: num(1, 0, 4),
    edgeLight: num(0.7, 0, 1),
    rainbow: num(0, 0, 1),
    facets: types.number(0, {range: [0, 8], nudgeMultiplier: 1}),
    hottest: rgb(1, 0.55, 0.14),
  })
  const lights = sheet.object('Lights', {
    overhead: types.compound({
      color: rgb(0.95, 0.98, 1),
      power: num(2, 0, 10),
      width: num(1, 0.1, 3),
    }),
    left: types.compound({
      color: rgb(0.72, 0.84, 1),
      power: num(1.5, 0, 10),
      angle: num(-71.62, -180, 180),
    }),
    right: types.compound({
      color: rgb(1, 0.86, 0.76),
      power: num(1, 0, 10),
      angle: num(85.94, -180, 180),
    }),
    bounce: types.compound({
      color: rgb(0.5, 0.66, 1),
      power: num(0.2, 0, 3),
    }),
    roomTop: rgb(0.075, 0.085, 0.12),
    roomBottom: rgb(0.006, 0.007, 0.011),
  })
  const floor = sheet.object('Floor', {
    height: num(-1.2, -3, 0),
    mirror: num(0.75, 0, 3),
    reach: num(1, 0.2, 4),
    tint: rgb(1, 1, 1),
    ripples: num(0, 0, 1),
    rippleScale: num(6, 1, 30),
  })
  const backdrop = sheet.object('Backdrop', {
    middle: rgb(0.016, 0.018, 0.027),
    edges: rgb(0.003, 0.003, 0.005),
    haze: num(0.07, 0, 0.5),
    exposure: num(1, 0, 5),
    grain: num(0.022, 0, 0.3),
  })
  const camera = sheet.object('Camera', {
    distance: num(7.5, 2, 13),
    height: num(0.35, -1, 6),
    zoom: num(1, 0.3, 4),
    orbit: num(0, -180, 180),
    roll: num(0, -180, 180),
  })

  const names = sheet.object(
    'Page / Sheet names',
    textStyleProps({
      color: '#ffffff',
      alpha: 0.93,
      weight: 500,
      tracking: -0.04,
      leading: 1.1,
    }),
  )
  const callList = sheet.object(
    'Page / Calls',
    textStyleProps({
      color: '#dfe3ec',
      weight: 400,
      leading: 19 / 12,
      font: 'mono',
    }),
  )
  const chips = sheet.object('Page / Droplet buttons', {
    ink: colour('#dfe3ec', 0.55),
    activeInk: colour('#f4f6fb'),
    fill: types.rgba({r: 12 / 255, g: 12 / 255, b: 16 / 255, a: 0.6}),
    border: colour('#dfe3ec', 0.16),
    activeBorder: colour('#dfe3ec', 0.34),
    radius: num(99, 0, 99),
  })
  addGrade(shell, sheet)

  names.onValuesChange((v) => {
    shell.stage
      .querySelectorAll<HTMLElement>('.sheet h2 span')
      .forEach((element) =>
        // The page dims the name of an unloaded sheet itself.
        applyTextStyle(element, v),
      )
  })
  callList.onValuesChange((v) =>
    applyTextStyle(shell.stage.querySelector<HTMLElement>('.calls')!, v),
  )
  chips.onValuesChange((v) => {
    setVars(shell.stage, {
      '--chip-ink': v.ink,
      '--chip-ink-on': v.activeInk,
      '--chip-fill': v.fill,
      '--chip-border': v.border,
      '--chip-border-on': v.activeBorder,
      '--chip-radius': `${v.radius}px`,
    })
  })

  type Lamp = {color: {r: number; g: number; b: number}; power: number}
  const lamp = ({color: {r, g, b}, power}: Lamp) => [r, g, b, power]

  let swellTime = 0
  return (seconds: number, delta: number): Record<string, UniformValue> => {
    const {overhead, left, right, bounce, roomTop, roomBottom} = lights.value
    // Counted up, so a change of speed doesn't make the surface jump.
    if (seconds > 0) swellTime += delta * metal.value.speed
    return {
      uTension: metal.value.tension,
      uSwell: metal.value.swell,
      uSwellScale: metal.value.swellScale,
      uSwellTime: swellTime,
      uReflections: metal.value.reflections,
      uRim: metal.value.edgeLight,
      uRainbow: metal.value.rainbow,
      uFacets: Math.round(metal.value.facets),
      uHottest: metal.value.hottest,
      uOverhead: lamp(overhead),
      uLeft: lamp(left),
      uRight: lamp(right),
      uBounce: lamp(bounce),
      uLightSpin: [overhead.width, left.angle * radians, right.angle * radians],
      uRoomHigh: roomTop,
      uRoomLow: roomBottom,
      uFloor: floor.value.height,
      uMirror: floor.value.mirror,
      uFloorReach: floor.value.reach,
      uFloorTint: floor.value.tint,
      uRipples: floor.value.ripples,
      uRippleScale: floor.value.rippleScale,
      uBackHigh: backdrop.value.middle,
      uBackLow: backdrop.value.edges,
      uHaze: backdrop.value.haze,
      uExposure: backdrop.value.exposure,
      uGrain: backdrop.value.grain,
      uFrom: [
        1 / camera.value.zoom,
        camera.value.height,
        camera.value.distance,
      ],
      uOrbit: camera.value.orbit * radians,
      uRoll: camera.value.roll * radians,
    }
  }
}
