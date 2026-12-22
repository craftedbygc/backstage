/*
 * @jest-environment jsdom
 */
import {setRemoteVersionsOption} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import type {
  RemoteVersionsAccess,
  RemoteVersionsProvider,
} from '@unseenco/backstage/studio/remoteVersions/types'
import {
  claudeSetup,
  connectPromptDone,
  finishConnectPrompt,
  refreshClaudeSetup,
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

test('asks the server how far the person is, and keeps the answer if it fails', async () => {
  let answer: () => Promise<RemoteVersionsAccess>
  setRemoteVersionsOption({
    mode: 'remote',
    provider: {
      site: 's',
      checkAccess: () => answer(),
    } as unknown as RemoteVersionsProvider,
  })
  const site = {id: 's', name: 'S'}

  answer = async () => ({site, agents: true, claude: 'connected'})
  await refreshClaudeSetup()
  expect(claudeSetup.get()).toBe('connected')

  answer = async () => Promise.reject(new Error('offline'))
  await refreshClaudeSetup()
  expect(claudeSetup.get()).toBe('connected')

  // Disconnected since: back to every step.
  answer = async () => ({site, agents: true})
  await refreshClaudeSetup()
  expect(claudeSetup.get()).toBeUndefined()
  setRemoteVersionsOption(undefined)
})
