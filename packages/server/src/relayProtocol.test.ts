import fs from 'fs'
import path from 'path'
import {
  RELAY_CALL_TIMEOUT_MS,
  RELAY_MAX_MESSAGE_LENGTH,
  parseRelayServerMessage,
  parseRelayTabMessage,
  relaySubprotocols,
  sessionFromSubprotocols,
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
  agent: {name: 'Claude'},
  timeoutMs: RELAY_CALL_TIMEOUT_MS,
}

test.each(['relayProtocol.ts', 'studioAuthProtocol.ts'])(
  "the server's %s matches Studio's copy",
  (file) => {
    const read = (dir: string) =>
      fs
        .readFileSync(path.join(__dirname, dir, file), 'utf8')
        .replace(/\r\n/g, '\n')
    const own = read('.')
    expect(own.slice(own.indexOf('/**'))).toBe(
      read('../../../backstage/shared/src'),
    )
  },
)

test('the session travels in the subprotocols', () => {
  const header = relaySubprotocols('bs_user_ab_c-D_9').join(', ')
  expect(sessionFromSubprotocols(header)).toBe('bs_user_ab_c-D_9')
  // Another version, no session, an empty one, no header.
  expect(
    sessionFromSubprotocols('backstage-relay.v0, backstage-session.k'),
  ).toBeUndefined()
  expect(sessionFromSubprotocols('backstage-relay.v1')).toBeUndefined()
  expect(
    sessionFromSubprotocols('backstage-relay.v1, backstage-session.'),
  ).toBeUndefined()
  expect(sessionFromSubprotocols(null)).toBeUndefined()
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

test('server messages: calls always name their agent and have a deadline', () => {
  expect(parseRelayServerMessage('{"type":"welcome"}')).toEqual({
    type: 'welcome',
  })
  expect(parseRelayServerMessage(JSON.stringify(call))).toEqual(call)
  for (const bad of [
    {...call, agent: undefined},
    {...call, agent: {}},
    {...call, timeoutMs: undefined},
    {...call, timeoutMs: 0},
    {...call, timeoutMs: RELAY_CALL_TIMEOUT_MS + 1},
    {...call, callId: ''},
  ])
    expect(parseRelayServerMessage(JSON.stringify(bad))).toBeUndefined()
})
