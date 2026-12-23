import {shouldSyncPageScrollWhenApplyingTimelineUpdate} from './RemoteSequenceSync'

describe('RemoteSync', () => {
  describe('shouldSyncPageScrollWhenApplyingTimelineUpdate', () => {
    it('syncs page scroll on the main listener when remote scrubs', () => {
      expect(
        shouldSyncPageScrollWhenApplyingTimelineUpdate(false, 'page'),
      ).toBe(true)
    })

    it('does not sync page scroll on the remote editor when main scrolls', () => {
      expect(shouldSyncPageScrollWhenApplyingTimelineUpdate(true, 'page')).toBe(
        false,
      )
    })

    it('ignores non-page sequence modes', () => {
      expect(
        shouldSyncPageScrollWhenApplyingTimelineUpdate(false, 'time'),
      ).toBe(false)
    })
  })
})
