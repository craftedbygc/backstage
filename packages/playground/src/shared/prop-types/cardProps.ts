import {types} from '@unseenco/backstage'

export type Starter = {
  title: string
  artwork: string
  number: number
  x: number
  finish: 'matte' | 'holo' | 'chrome'
}

/** One of every prop type, each doing something you can see. */
export const cardProps = (defaults: Starter) => ({
  title: types.string(defaults.title),
  // `range` draws a slider fill in Details, `precision` sets the decimals shown.
  titleSize: types.number(40, {range: [16, 90], precision: 0, label: 'size'}),
  tracking: types.number(-0.045, {
    range: [-0.12, 0.3],
    precision: 3,
    nudgeMultiplier: 0.005,
  }),
  // `types.image` values are file names, looked up in the project's assets.
  artwork: types.image(defaults.artwork),
  layout: types.stringLiteral('full', {
    full: 'Full bleed',
    framed: 'Framed',
    split: 'Split',
  }),
  finish: types.stringLiteral(defaults.finish, {
    matte: 'Matte',
    holo: 'Holographic',
    chrome: 'Chrome',
  }),
  shine: types.number(0.7, {range: [0, 1], nudgeMultiplier: 0.01}),
  theme: types.stringLiteral(
    'dark',
    {light: 'Light', dark: 'Dark'},
    {as: 'switch'},
  ),
  sold: types.boolean(false),
  colors: {
    ink: types.rgba({r: 1, g: 1, b: 1, a: 1}),
    edge: types.rgba({r: 0.05, g: 0.05, b: 0.06, a: 1}),
  },
  edition: types.compound({
    number: types.number(defaults.number, {range: [1, 200], precision: 0}),
    of: types.number(200, {range: [1, 999], precision: 0}),
    price: types.compound({
      currency: types.stringLiteral('GBP', {GBP: '£', EUR: '€', USD: '$'}),
      amount: types.number(85, {range: [0, 500], precision: 0}),
    }),
  }),
  // An {x, y, z} compound shows as one row of three fields.
  position: {
    x: types.number(defaults.x, {range: [-600, 600]}),
    y: types.number(0, {range: [-300, 300]}),
    z: types.number(0, {range: [-600, 400]}),
  },
  rotation: {
    x: types.number(0, {range: [-180, 180]}),
    y: types.number(0, {range: [-180, 180]}),
    z: types.number(0, {range: [-180, 180]}),
  },
})

/** Props of the sheet itself, set with `sheet.props()`. */
export const tableProps = {
  surface: types.rgba({r: 0.075, g: 0.075, b: 0.085, a: 1}),
  light: types.rgba({r: 0.62, g: 0.68, b: 0.86, a: 1}),
  brightness: types.number(0.5, {range: [0, 1], nudgeMultiplier: 0.01}),
}
