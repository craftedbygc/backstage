/*
 * @jest-environment jsdom
 */
import {
  connectPromptDone,
  finishConnectPrompt,
  shouldOfferConnect,
} from './connectPrompt'

describe('shouldOfferConnect', () => {
  const ready = {status: 'listening', transport: 'relay'} as const

  test('offers it once the relay has let the tab in', () => {
    expect(shouldOfferConnect(ready, false, false)).toBe(true)
  })

  test('not when signed out, agents are off, or on the dev server', () => {
    expect(shouldOfferConnect({status: 'off'}, false, false)).toBe(false)
    expect(
      shouldOfferConnect({status: 'off', transport: 'relay'}, false, true),
    ).toBe(false)
    expect(
      shouldOfferConnect(
        {status: 'listening', transport: 'local'},
        false,
        false,
      ),
    ).toBe(false)
  })

  test('not once an agent has called, or it was hidden', () => {
    const mcpClient = {name: 'Claude', lastSeenAt: 1}
    expect(shouldOfferConnect({...ready, mcpClient}, false, false)).toBe(false)
    expect(shouldOfferConnect(ready, true, false)).toBe(false)
  })

  test('a dropped connection only keeps it while it is open', () => {
    const dropped = {...ready, status: 'retrying'} as const
    expect(shouldOfferConnect(dropped, false, false)).toBe(false)
    expect(shouldOfferConnect(dropped, false, true)).toBe(true)
  })
})

test('finishing is remembered in this browser', () => {
  localStorage.clear()
  connectPromptDone.set(false)
  finishConnectPrompt()
  expect(connectPromptDone.get()).toBe(true)
  expect(localStorage.length).toBe(1)
})
