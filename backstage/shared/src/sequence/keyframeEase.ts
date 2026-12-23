import type {KeyframeEase} from '@unseenco/backstage/projects/store/types/SheetState_Historic'

/** How quickly a spring settles: its swings shrink to e^-7, about 0.1%, by the end. */
const DECAY = 7

/**
 * The curve of an ease, from 0 at the start of the tween to 1 at the end. It passes 1
 * when it overshoots.
 */
export function createEase(ease: KeyframeEase): (time: number) => number {
  return ease.type === 'spring'
    ? spring(ease.bounce)
    : bounce(ease.count, ease.height)
}

/**
 * A damped spring, stretched so it settles by the end of the tween. That cancels out
 * its speed, so all that's left to set is how much it swings.
 */
function spring(amount: number): (time: number) => number {
  const damping = 1 - Math.min(amount, 0.95)
  const frequency = DECAY * Math.sqrt(1 / (damping * damping) - 1)
  const swing = (time: number) =>
    1 -
    Math.exp(-DECAY * time) *
      (Math.cos(frequency * time) +
        DECAY * (frequency ? Math.sin(frequency * time) / frequency : time))
  // What's left of the swing at the end, spread over the tween so it lands exactly
  const rest = 1 - swing(1)
  return (time) => swing(time) + rest * time
}

/** A ball dropped on the target. `bounce(3, 0.25)` is the classic bounce-out. */
function bounce(count: number, height: number): (time: number) => number {
  // Each rebound is an arc that is slower, so shorter in time, by the same ratio
  const ratio = Math.sqrt(height)
  let total = 1
  for (let i = 1, half = ratio; i <= count; i++, half *= ratio) {
    total += 2 * half
  }
  return (time) => {
    let t = time * total
    if (t < 1) return t * t
    t -= 1
    let half = ratio
    for (let i = 1; i < count && t >= 2 * half; i++) {
      t -= 2 * half
      half *= ratio
    }
    return 1 - half * half + (t - half) * (t - half)
  }
}

const POINTS = 160

/** Points along the curve as `[time, value]`, to draw it. */
export function easePoints(ease: KeyframeEase): Array<[number, number]> {
  const valueAt = createEase(ease)
  return Array.from({length: POINTS + 1}, (_, i) => [
    i / POINTS,
    valueAt(i / POINTS),
  ])
}
