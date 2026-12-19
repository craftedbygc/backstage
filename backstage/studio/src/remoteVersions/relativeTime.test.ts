import {relativeTime} from './relativeTime'

describe('relativeTime', () => {
  const now = Date.parse('2026-06-10T12:00:00Z')
  const ago = (ms: number) => new Date(now - ms).toISOString()

  test('buckets', () => {
    expect(relativeTime(ago(10_000), now)).toBe('just now')
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 min ago')
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('3 h ago')
    expect(relativeTime(ago(2 * 86_400_000), now)).toBe('2 d ago')
  })

  test('future and invalid input', () => {
    expect(relativeTime(ago(-60_000), now)).toBe('just now')
    expect(relativeTime('nope', now)).toBe('')
  })
})
