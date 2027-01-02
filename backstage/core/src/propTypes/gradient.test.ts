/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import {controls} from '@unseenco/backstage/controls'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'

const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const testFull = isLite ? test.skip : test

const stops = (...colors: string[]) =>
  colors.map((color, i) => ({color, at: i / (colors.length - 1)}))
const text = (...colors: string[]) =>
  stops(...colors)
    .map(({color, at}) => `${color} ${at * 100}%`)
    .join(', ')

const [red, green, blue] = ['#ff0000', '#00ff00', '#0000ff']

let n = 0
async function setup(sheetState: object = {}, options = {}, shared = {}) {
  const project = getProject(`Gradients ${n++}`, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      sheetsById: {
        Hero: {staticOverrides: {byObject: {}}, ...sheetState},
        ...shared,
      },
      revisionHistory: [],
    } as $IntentionalAny,
  })
  await project.ready
  const sheet = project.sheet('Hero')
  const sky = sheet.object(
    'Sky',
    {colors: types.gradient(stops(red, blue)), size: 1, wind: 1},
    options,
  )
  return {sheet, sky}
}

const staticColors = (...colors: string[]) => ({
  staticOverrides: {byObject: {Sky: {colors: stops(...colors)}}},
})

test('has the default, or the saved value', async () => {
  expect(`${(await setup()).sky.value.colors}`).toBe(text(red, blue))
  const {sky} = await setup(staticColors(red, green, blue))
  expect(`${sky.value.colors}`).toBe(text(red, green, blue))
  expect(sky.value.colors[1].color).toMatchObject({r: 0, g: 1, b: 0, a: 1})
  // One that can't be read doesn't replace the default
  const broken = await setup({
    staticOverrides: {byObject: {Sky: {colors: [{color: red, at: 0}]}}},
  })
  expect(`${broken.sky.value.colors}`).toBe(text(red, blue))
})

test('keeps its text next to props that are not saved', async () => {
  const {sky} = await setup(staticColors(red, green), {transient: ['wind']})
  expect(`${sky.value.colors}`).toBe(text(red, green))
})

test('initialValue takes the place of the default', async () => {
  const {sky} = await setup()
  sky.initialValue = {colors: types.gradient(stops(green, blue)).default}
  getCoreTicker().tick()
  expect(`${sky.value.colors}`).toBe(text(green, blue))
})

test('a variant replaces the whole gradient', async () => {
  const {sky, sheet} = await setup({
    ...staticColors(red, green, blue),
    staticOverridesByVariant: {
      mobile: {byObject: {Sky: {colors: stops(blue, red)}}},
    },
    variantObjectOverrides: {mobile: ['Sky']},
  })
  expect(`${sky.value.colors}`).toBe(text(red, green, blue))
  sheet.declareSequenceVariants(['default', 'mobile'])
  sheet.setActiveSequenceVariant('mobile')
  getCoreTicker().tick()
  expect(`${sky.value.colors}`).toBe(text(blue, red))
})

test("a sheet's own gradient replaces the whole shared one", async () => {
  const shared = {
    $shared: {
      staticOverrides: {byObject: {Sky: {colors: stops(red, green, blue)}}},
    },
  }
  const linked = await setup({}, {shared: true}, shared)
  expect(`${linked.sky.value.colors}`).toBe(text(red, green, blue))
  const own = await setup(staticColors(blue, red), {shared: true}, shared)
  expect(`${own.sky.value.colors}`).toBe(text(blue, red))
})

test('a visitor can set it, and reset another prop', async () => {
  const {sky} = await setup()
  const panel = controls([sky.props])
  panel.set(sky.props.colors, stops(green, red, blue))
  panel.set(sky.props.size, 2)
  panel.reset(sky.props.size)
  expect(`${sky.value.colors}`).toBe(text(green, red, blue))
  expect(panel.toJSON()).toEqual({
    Hero: {
      Sky: {
        colors: stops(`${green}ff`, `${red}ff`, `${blue}ff`),
      },
    },
  })
  const saved = JSON.stringify(panel.toJSON())
  panel.reset()
  expect(`${sky.value.colors}`).toBe(text(red, blue))
  panel.load(saved)
  expect(`${sky.value.colors}`).toBe(text(green, red, blue))

  const [field] = panel.fields
  expect(field).toMatchObject({name: 'colors', type: 'gradient'})
  expect(field.set([{color: red, at: 0}])).toBe(false)
  // The one it had: nothing left to reset
  expect(field.set(stops(red, blue))).toBe(true)
  expect(field.isSet).toBe(false)
})

testFull('fades between keyframes with other numbers of stops', async () => {
  const keyframes = [stops(red, blue), stops(red, green, blue)].map(
    (value, i) => ({
      id: `k${i}`,
      position: i,
      value,
      handles: [1, 1, 0, 0],
      connectedRight: true,
      type: 'bezier',
    }),
  )
  const {sky, sheet} = await setup({
    sequencesById: {
      default: {
        type: 'PositionalSequence',
        length: 10,
        subUnitsPerUnit: 60,
        tracksByObject: {
          Sky: {
            trackIdByPropPath: {'["colors"]': 'a'},
            trackData: {a: {type: 'BasicKeyframedTrack', keyframes}},
          },
        },
      },
    },
  })
  const at = (position: number) => {
    sheet.sequence.position = position
    getCoreTicker().tick()
    return `${sky.value.colors}`
  }
  expect(at(0)).toBe(text(red, blue))
  expect(at(0.5)).toMatch(/^#ff0000 0%, #\w+ 50%, #0000f[ef] 100%$/)
  expect(at(1)).toBe(text(red, green, blue))
})

test('a default that is not a gradient is an error', () => {
  expect(() => types.gradient([{color: red, at: 0}])).toThrow(/two stops/)
})
