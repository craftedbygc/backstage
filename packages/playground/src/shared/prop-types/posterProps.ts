import {types} from '@unseenco/backstage'

/** One of every prop type, each doing something you can see. */
export const posterProps = (defaults: {
  title: string
  artwork: string
  x: number
  y: number
}) => ({
  title: types.string(defaults.title),
  // `range` draws a slider fill in Details, `precision` sets the decimals shown.
  titleSize: types.number(38, {range: [16, 64], precision: 0, label: 'size'}),
  tracking: types.number(-0.025, {
    range: [-0.1, 0.3],
    precision: 3,
    nudgeMultiplier: 0.005,
  }),
  layout: types.stringLiteral('poster', {
    poster: 'Poster',
    framed: 'Framed',
    split: 'Split',
  }),
  theme: types.stringLiteral(
    'light',
    {light: 'Light', dark: 'Dark'},
    {as: 'switch'},
  ),
  soldOut: types.boolean(false, {label: 'sold out'}),
  artwork: types.image(defaults.artwork),
  colors: {
    paper: types.rgba({r: 0.92, g: 0.87, b: 0.8, a: 1}),
    ink: types.rgba({r: 0.11, g: 0.09, b: 0.07, a: 1}),
  },
  ticket: types.compound({
    venue: types.string('Main Stage'),
    price: types.compound({
      currency: types.stringLiteral('GBP', {GBP: '£', EUR: '€', USD: '$'}),
      amount: types.number(24, {range: [0, 100], precision: 2}),
    }),
  }),
  // An {x, y, z} compound shows as one row of three fields.
  position: {
    x: types.number(defaults.x, {range: [0, 940]}),
    y: types.number(defaults.y, {range: [0, 380]}),
    z: types.number(0, {range: [-200, 200]}),
  },
  rotation: types.number(0, {range: [-30, 30]}),
})

/** Props of the sheet itself, set with `sheet.props()`. */
export const foyerProps = {
  wall: types.rgba({r: 0.2, g: 0.22, b: 0.3, a: 1}),
  lamp: types.number(0.8, {range: [0, 1]}),
}
