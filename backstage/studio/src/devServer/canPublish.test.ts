import {canPublish} from './devServerClient'

describe('canPublish', () => {
  it('is true only when a dev server is connected', () => {
    expect(
      canPublish({state: 'connected', url: 'u', projects: [], revisions: {}}),
    ).toBe(true)
    for (const state of ['disabled', 'checking', 'absent'] as const) {
      expect(canPublish({state})).toBe(false)
    }
  })
})
