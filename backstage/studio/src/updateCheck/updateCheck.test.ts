/*
 * @jest-environment jsdom
 */
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {startUpdateCheck} from './updateCheck'
import {pickUpdate} from './versions'

describe('pickUpdate', () => {
  const tags = {latest: '0.8.0', dev: '0.8.1-dev.2', rc: '0.9.0-rc.0'}

  it('compares stable users with latest only', () => {
    expect(pickUpdate('0.7.9', tags)).toBe('0.8.0')
    expect(pickUpdate('0.8.0', tags)).toBeUndefined()
  })

  it('compares prerelease users with latest and their own channel', () => {
    expect(pickUpdate('0.8.1-dev.2', tags)).toBeUndefined()
    expect(pickUpdate('0.8.1-dev.0', tags)).toBe('0.8.1-dev.2')
    expect(pickUpdate('0.8.1-dev.2', {...tags, latest: '0.8.1'})).toBe('0.8.1')
    expect(pickUpdate('0.8.1-dev.2', {dev: '0.8.1-dev.10'})).toBe(
      '0.8.1-dev.10',
    )
  })

  it('ignores what it cannot read', () => {
    expect(pickUpdate('nonsense', tags)).toBeUndefined()
    expect(pickUpdate('0.8.0', {latest: 9})).toBeUndefined()
  })
})

describe('startUpdateCheck', () => {
  const day = 24 * 60 * 60 * 1000
  const fetch = jest.fn()
  const flush = () => new Promise((resolve) => setTimeout(resolve))
  const titles = () => notificationsStore.getSnapshot().map((n) => n.title)

  const check = async (now: number) => {
    const stop = startUpdateCheck('0.8.0', now)
    await flush()
    return stop
  }

  beforeEach(() => {
    // Clearing writes `dismissed`, so empty the store first.
    notificationsStore.clear()
    localStorage.clear()
    fetch.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({version: '0.9.0'}),
    })
    globalThis.fetch = fetch
  })

  it('asks once a day and toasts a version once', async () => {
    await check(day)
    notificationsStore.clear()
    localStorage.setItem(
      'backstage-studio.updateCheck',
      JSON.stringify({
        checkedAt: day,
        tags: {latest: '0.9.0'},
        announced: '0.9.0',
      }),
    )
    await check(day + 1000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(notificationsStore.getSnapshot()[0].quiet).toBe(true)
    await check(day * 2 + 1)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('stays away once dismissed, but not when only stopped', async () => {
    const stop = await check(day)
    stop()
    expect(titles()).toEqual([])
    await check(day)
    expect(titles()).toEqual(['Backstage.js 0.9.0 is available'])
    notificationsStore.clear()
    await check(day)
    expect(titles()).toEqual([])
  })

  it('is silent when the request fails, and waits a day', async () => {
    fetch.mockRejectedValue(new Error('blocked'))
    await check(day)
    await check(day + 1000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(titles()).toEqual([])
  })
})
