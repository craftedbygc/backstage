import {canPublish} from './devServerClient'
import type {DevServerStatus} from './devServerClient'

const connected: DevServerStatus = {
  state: 'connected',
  url: 'u',
  projects: [],
  revisions: {},
  bridge: false,
}

describe('canPublish', () => {
  it('is true with a connected dev server', () => {
    expect(canPublish(connected, true)).toBe(true)
  })

  it('is true on a local page without a dev server (downloads the file)', () => {
    for (const state of ['disabled', 'checking', 'absent'] as const) {
      expect(canPublish({state}, true)).toBe(true)
    }
  })

  it('is false on a hosted page (staging, production) without a dev server', () => {
    for (const state of ['disabled', 'checking', 'absent'] as const) {
      expect(canPublish({state}, false)).toBe(false)
    }
  })
})
