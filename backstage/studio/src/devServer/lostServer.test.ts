/*
 * @jest-environment jsdom
 */
import {devServerStatus, startDevServerDetection} from './devServerClient'
import {DEV_SERVER_API_VERSION} from '@unseenco/backstage-shared/devServerProtocol'

describe('a dev server that stops answering', () => {
  let answering = true
  let stop = () => {}
  const fetchMock = jest.fn(async () => {
    if (!answering) throw new Error('down')
    const body = {
      ok: true,
      name: 'backstage-dev-server',
      apiVersion: DEV_SERVER_API_VERSION,
      projects: [],
      bridge: true,
    }
    return {ok: true, status: 200, json: async () => body}
  })

  beforeEach(() => {
    jest.useFakeTimers()
    answering = true
    fetchMock.mockClear()
    ;(globalThis as any).fetch = fetchMock
    stop = startDevServerDetection()
  })
  afterEach(() => {
    stop()
    jest.useRealTimers()
    delete (globalThis as any).fetch
  })
  const advance = async (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      jest.advanceTimersByTime(100)
      for (let i = 0; i < 10; i++) await Promise.resolve()
    }
  }
  const state = () => devServerStatus.get().state

  test('is found again without the window regaining focus', async () => {
    await advance(100)
    expect(state()).toBe('connected')
    answering = false
    await advance(3100)
    expect(state()).toBe('absent')
    answering = true
    await advance(3100)
    expect(state()).toBe('connected')
  })

  test('is looked for a few times only', async () => {
    await advance(100)
    answering = false
    await advance(180_000)
    expect(state()).toBe('absent')
    const calls = fetchMock.mock.calls.length
    await advance(600_000)
    expect(fetchMock.mock.calls.length).toBe(calls)
  })
})
