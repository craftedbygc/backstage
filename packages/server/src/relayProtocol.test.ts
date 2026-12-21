import fs from 'fs'
import path from 'path'
import {
  RELAY_CALL_TIMEOUT_MS,
  RELAY_MAX_MESSAGE_LENGTH,
  parseRelayServerMessage,
  parseRelayTabMessage,
  relaySubprotocols,
  siteKeyFromSubprotocols,
} from './relayProtocol'
import type {RelayServerMessage, RelayTabMessage} from './relayProtocol'

const info = {
  pageUrl: 'https://review.example.com/',
  title: 'Home',
  projects: ['Hero'],
  focusedAt: 5,
}
const call: RelayServerMessage = {
  type: 'call',
  callId: 'c1',
  name: 'listProjects',
  args: {},
  from: {email: 'someone@example.com', client: 'Claude'},
  timeoutMs: RELAY_CALL_TIMEOUT_MS,
}

test("the server's relay protocol matches Studio's copy", () => {
  const read = (file: string) =>
    fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n')
  const studio = read('../../../backstage/shared/src/relayProtocol.ts')
  const own = read('relayProtocol.ts')
  expect(own.slice(own.indexOf('/**'))).toBe(studio)
})

test('the site key travels in the subprotocols', () => {
  const header = relaySubprotocols('bs_site_ab_c-D_9').join(', ')
  expect(siteKeyFromSubprotocols(header)).toBe('bs_site_ab_c-D_9')
  // Another version, no key, an empty key, no header.
  expect(
    siteKeyFromSubprotocols('backstage-relay.v0, backstage-key.k'),
  ).toBeUndefined()
  expect(siteKeyFromSubprotocols('backstage-relay.v1')).toBeUndefined()
  expect(
    siteKeyFromSubprotocols('backstage-relay.v1, backstage-key.'),
  ).toBeUndefined()
  expect(siteKeyFromSubprotocols(null)).toBeUndefined()
})

test('tab messages round-trip, without extra fields', () => {
  const messages: RelayTabMessage[] = [
    {type: 'hello', sessionId: 'tab-1', info},
    {type: 'info', info},
    {type: 'result', callId: 'c1', result: {ok: true, result: [1]}},
    {
      type: 'result',
      callId: 'c1',
      result: {ok: false, error: {code: 'X', message: 'no', path: 'a'}},
    },
  ]
  for (const m of messages)
    expect(parseRelayTabMessage(JSON.stringify({...m, extra: 1}))).toEqual(m)
})

test('bad tab messages are refused', () => {
  for (const m of [
    {type: 'call'},
    {type: 'hello', info},
    {type: 'hello', sessionId: 'a b', info},
    {type: 'info', info: {...info, projects: [1]}},
    {type: 'info', info: {...info, focusedAt: null}},
    {type: 'result', callId: 'c1', result: {ok: false}},
    [],
    null,
  ])
    expect(parseRelayTabMessage(JSON.stringify(m))).toBeUndefined()
  expect(parseRelayTabMessage('{')).toBeUndefined()
  expect(parseRelayTabMessage(new ArrayBuffer(2))).toBeUndefined()
  const long = {
    type: 'result',
    callId: 'c1',
    result: {ok: true, result: 'x'.repeat(RELAY_MAX_MESSAGE_LENGTH)},
  }
  expect(parseRelayTabMessage(JSON.stringify(long))).toBeUndefined()
})

test('server messages: calls always say who they are from and have a deadline', () => {
  expect(parseRelayServerMessage('{"type":"welcome"}')).toEqual({
    type: 'welcome',
  })
  expect(parseRelayServerMessage(JSON.stringify(call))).toEqual(call)
  for (const bad of [
    {...call, from: undefined},
    {...call, from: {email: '', client: 'Claude'}},
    {...call, timeoutMs: undefined},
    {...call, timeoutMs: 0},
    {...call, timeoutMs: RELAY_CALL_TIMEOUT_MS + 1},
    {...call, callId: ''},
  ])
    expect(parseRelayServerMessage(JSON.stringify(bad))).toBeUndefined()
})
