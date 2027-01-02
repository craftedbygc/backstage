import {
  gradientToJson,
  interpolateGradient,
  isGradientValue,
  sampleGradient,
  toGradient,
} from './gradient'

/** `'#f00 0, #00f 1'` as a gradient. */
const parse = (text: string) =>
  toGradient(
    text.split(', ').map((stop) => {
      const [color, at] = stop.split(' ')
      return {color, at: Number(at)}
    }),
  )!

describe('toGradient()', () => {
  test('reads stops in any order, with colours as text or channels', () => {
    const gradient = toGradient([
      {color: {r: 0, g: 0, b: 1, a: 0.2}, at: 2},
      {color: '#f00', at: 0},
      {color: '#00ff0080', at: 1 / 3},
    ])!
    expect(gradient.map(({at}) => at)).toEqual([0, 1 / 3, 1])
    expect(`${gradient}`).toBe('#ff0000 0%, #00ff0080 33.33%, #0000ff33 100%')
  })

  test('refuses what is not a gradient', () => {
    const red = {color: '#f00', at: 0}
    for (const json of [
      undefined,
      null,
      '#f00',
      {},
      [],
      [red],
      [red, null],
      [red, {color: 'red', at: 1}],
      [red, {color: {r: 1, g: 0, b: 0}, at: 1}],
      [red, {color: '#f00'}],
      [red, {color: '#f00', at: NaN}],
      [red, {color: '#f00', at: '1'}],
    ]) {
      expect(toGradient(json)).toBe(undefined)
      expect(isGradientValue(json)).toBe(false)
    }
  })

  test('saves as plain JSON that reads back the same', () => {
    const gradient = parse('#f00 0, #00f8 0.4')
    const json = gradientToJson(gradient)
    expect(Object.keys(json)).toEqual(['0', '1'])
    expect(Object.keys(json[0].color)).toEqual(['r', 'g', 'b', 'a'])
    expect(isGradientValue(json)).toBe(true)
    expect(`${toGradient(JSON.parse(JSON.stringify(json)))}`).toBe(
      `${gradient}`,
    )
  })
})

test('sampleGradient() gives the colour that CSS draws', () => {
  const at = (text: string, place: number) =>
    `${sampleGradient(parse(text), place)}`
  const threeStops = '#000 0.2, #fff 0.4, #f00 0.8'
  expect(at(threeStops, 0)).toBe('#000000')
  expect(at(threeStops, 0.3)).toBe('#7f7f7f')
  expect(at(threeStops, 0.4)).toBe('#ffffff')
  expect(at(threeStops, 0.6)).toBe('#ff7f7f')
  expect(at(threeStops, 1)).toBe('#ff0000')
  // From an edge on, it's the second colour
  expect(at('#f00 0.5, #00f 0.5', 0.49)).toBe('#ff0000')
  expect(at('#f00 0.5, #00f 0.5', 0.5)).toBe('#0000ff')
  // A transparent colour doesn't darken the other one
  expect(at('#f00 0, #0000 1', 0.5)).toBe('#ff00007f')
})

describe('interpolateGradient()', () => {
  /** Channels and place of each stop, without the error of the conversions. */
  const between = (left: string, right: string, progression: number) =>
    interpolateGradient(parse(left), parse(right), progression).map(
      ({color: {r, g, b}, at}) => [r, g, b, at].map((n) => +n.toFixed(2)),
    )

  test('moves and recolours each stop when there are as many', () => {
    expect(between('#000 0, #f00 0.5', '#000 0.2, #f00 1', 0.5)).toEqual([
      [0, 0, 0, 0.1],
      [1, 0, 0, 0.75],
    ])
    // In Oklab, as for a colour prop
    expect(between('#000 0, #fff 1', '#fff 0, #000 1', 0.5)).toEqual([
      [0.39, 0.39, 0.39, 0],
      [0.39, 0.39, 0.39, 1],
    ])
  })

  test('fades when the number of stops differs', () => {
    const two = '#000 0, #fff 1'
    const three = '#000 0, #f00 0.5, #fff 1'
    expect(between(two, three, 1e-9)).toEqual([
      [0, 0, 0, 0],
      [0.5, 0.5, 0.5, 0.5],
      [1, 1, 1, 1],
    ])
    expect(between(three, two, 1e-9)).toEqual([
      [0, 0, 0, 0],
      [1, 0, 0, 0.5],
      [1, 1, 1, 1],
    ])
  })

  test('keeps a hard edge while it fades', () => {
    const plain = '#000 0, #000 1'
    const edge = '#f00 0, #f00 0.5, #00f 0.5, #00f 1'
    expect(between(edge, plain, 1e-9)).toEqual([
      [1, 0, 0, 0],
      [1, 0, 0, 0.5],
      [0, 0, 1, 0.5],
      [0, 0, 1, 1],
    ])
  })

  test('is exactly the one at each end', () => {
    const left = parse('#000 0, #fff 1')
    const right = parse('#000 0, #f00 0.5, #fff 1')
    expect(interpolateGradient(left, right, 0)).toBe(left)
    expect(interpolateGradient(left, right, 1)).toBe(right)
  })

  test('an ease that overshoots keeps the stops in order', () => {
    const left = parse('#000 0, #888 0.5, #fff 0.6')
    const right = parse('#000 0.4, #888 0.5, #fff 1')
    for (const progression of [-1, 1.5, 3]) {
      const places = interpolateGradient(left, right, progression).map(
        ({at}) => at,
      )
      expect(places).toEqual([...places].sort((a, b) => a - b))
      expect(Math.min(...places)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...places)).toBeLessThanOrEqual(1)
    }
  })
})
