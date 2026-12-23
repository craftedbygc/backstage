import {createEase, easePoints} from './keyframeEase'

const times = Array.from({length: 1001}, (_, i) => i / 1000)

/** Penner's bounce-out, as GSAP's `bounce.out`. */
function classicBounceOut(t: number): number {
  const n = 7.5625
  const d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}

describe('createEase()', () => {
  test('starts at 0 and lands on 1', () => {
    for (const ease of [
      {type: 'spring', bounce: 0},
      {type: 'spring', bounce: 0.5},
      {type: 'spring', bounce: 0.95},
      {type: 'bounce', count: 1, height: 0.5},
      {type: 'bounce', count: 8, height: 0.95},
    ] as const) {
      const valueAt = createEase(ease)
      expect(valueAt(0)).toBeCloseTo(0, 10)
      expect(valueAt(1)).toBeCloseTo(1, 10)
    }
  })

  test('a spring overshoots more the bouncier it is', () => {
    const peak = (bounce: number) =>
      Math.max(...times.map(createEase({type: 'spring', bounce})))
    expect(peak(0)).toBeCloseTo(1, 10)
    expect(peak(0.25)).toBeCloseTo(1.03, 2)
    expect(peak(0.5)).toBeCloseTo(1.163, 2)
    expect(peak(0.75)).toBeCloseTo(1.444, 2)
  })

  test('a spring moves as an Anime.js spring with the same settings', () => {
    // spring({bounce: 0.5, duration: 628}) of animejs 5.1.0, read every 100 ms with
    // `ease(ms / settlingDuration)`
    const animejs = [
      0, 0.3406, 0.8499, 1.1246, 1.153, 1.0744, 1.0021, 0.9743, 0.9791, 0.993,
      1.0022, 1.0043, 1.0026, 1.0004,
    ]
    // How long that spring takes to settle here: duration / (0.898 * (1 - bounce))
    const gap = (628 * 7) / (2 * Math.PI) / 0.5
    const valueAt = createEase({type: 'spring', bounce: 0.5})
    animejs.forEach((value, i) => {
      expect(Math.abs(valueAt((i * 100) / gap) - value)).toBeLessThan(0.002)
    })
  })

  test('3 bounces of a quarter are the classic bounce-out', () => {
    const valueAt = createEase({type: 'bounce', count: 3, height: 0.25})
    for (const time of times) {
      expect(valueAt(time)).toBeCloseTo(classicBounceOut(time), 10)
    }
  })

  test('easePoints() goes from start to end', () => {
    const points = easePoints({type: 'spring', bounce: 0.5})
    expect(points[0]).toEqual([0, 0])
    expect(points[points.length - 1]).toEqual([1, 1])
  })
})
