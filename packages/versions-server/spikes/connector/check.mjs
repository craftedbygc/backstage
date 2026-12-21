// Checks the connector the way an MCP client uses it: discovery, client
// registration, sign-in with PKCE, tool calls.
//   node check.mjs <public origin> [--discovery-only] [--slow <seconds>]
// Sign-in is only automatic with ALLOW_ANONYMOUS=1; with Google on, use
// --discovery-only and add the connector to Claude for the rest.
import assert from 'node:assert/strict'
import {createHash, randomBytes} from 'node:crypto'

const origin = process.argv[2]?.replace(/\/$/, '')
assert(origin, 'usage: node check.mjs <public origin>')
const mcpUrl = `${origin}/v1/mcp`
const step = (text) => console.log(`ok  ${text}`)
const rpc = (method, params, token) =>
  fetch(mcpUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? {authorization: `Bearer ${token}`} : {}),
    },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
  })

const unauthorized = await rpc('initialize', {})
assert.equal(unauthorized.status, 401)
const challenge = unauthorized.headers.get('www-authenticate') ?? ''
const metadataUrl = /resource_metadata="([^"]+)"/.exec(challenge)?.[1]
assert(metadataUrl?.startsWith(origin + '/'), `challenge: ${challenge}`)
step(`401 points at ${metadataUrl}`)

const resource = await (await fetch(metadataUrl)).json()
assert.equal(resource.resource, mcpUrl)
assert.deepEqual(resource.authorization_servers, [origin])
step('protected resource metadata')

const server = await (
  await fetch(`${origin}/.well-known/oauth-authorization-server`)
).json()
assert.equal(server.issuer, origin)
for (const key of [
  'authorization_endpoint',
  'token_endpoint',
  'registration_endpoint',
])
  assert(server[key]?.startsWith(origin + '/'), `${key}: ${server[key]}`)
step('authorization server metadata, every endpoint on the public origin')
console.log('    CIMD:', server.client_id_metadata_document_supported)

const redirectUri = 'https://claude.ai/api/mcp/auth_callback'
const registered = await fetch(server.registration_endpoint, {
  method: 'POST',
  headers: {'content-type': 'application/json'},
  body: JSON.stringify({
    client_name: 'Connector check',
    redirect_uris: [redirectUri],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }),
})
const client = await registered.json()
assert.equal(registered.status, 201, JSON.stringify(client))
step('client registration')

const verifier = randomBytes(32).toString('base64url')
const authorize = new URL(server.authorization_endpoint)
authorize.search = new URLSearchParams({
  response_type: 'code',
  client_id: client.client_id,
  redirect_uri: redirectUri,
  scope: 'studio offline_access',
  state: 'check-state',
  resource: mcpUrl,
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
})
const page = await fetch(authorize)
const html = await page.text()
assert.equal(page.status, 200, html)
const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1]
const cookie = page.headers
  .getSetCookie()
  .map((value) => value.split(';')[0])
  .join('; ')
assert(handle && cookie, 'consent page has a handle and sets its cookie')
step('consent page, with its cookie')
if (process.argv.includes('--discovery-only')) process.exit(0)

const approve = (headers) =>
  fetch(authorize, {
    method: 'POST',
    redirect: 'manual',
    headers: {origin, ...headers},
    body: new URLSearchParams({handle, decision: 'approve'}),
  })
assert.equal((await approve({})).status, 400)
step('approval without the cookie is refused')
const approved = await approve({cookie})
const location = approved.headers.get('location') ?? ''
assert(location.startsWith(redirectUri), `${approved.status} ${location}`)
const answer = new URL(location).searchParams
assert.equal(answer.get('state'), 'check-state')
step('approval redirects to the client')

const token = async (params) => {
  const res = await fetch(server.token_endpoint, {
    method: 'POST',
    body: new URLSearchParams({client_id: client.client_id, ...params}),
  })
  const body = await res.json()
  assert.equal(res.status, 200, JSON.stringify(body))
  return body
}
const first = await token({
  grant_type: 'authorization_code',
  code: answer.get('code'),
  redirect_uri: redirectUri,
  code_verifier: verifier,
  resource: mcpUrl,
})
assert(first.refresh_token, 'a refresh token')
const {access_token} = await token({
  grant_type: 'refresh_token',
  refresh_token: first.refresh_token,
})
step('token, then refresh')

const call = async (method, params) => {
  const res = await rpc(method, params, access_token)
  const text = await res.text()
  assert.equal(res.status, 200, `${method}: ${res.status} ${text}`)
  return JSON.parse(text).result
}
await call('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: {name: 'check', version: '0'},
})
const {tools} = await call('tools/list', {})
const who = await call('tools/call', {name: 'whoami', arguments: {}})
step(
  `tools ${tools.map((t) => t.name).join(', ')}; whoami: ${
    who.content[0].text
  }`,
)

const slow = process.argv.indexOf('--slow')
if (slow > 0) {
  const seconds = Number(process.argv[slow + 1])
  const started = Date.now()
  const res = await rpc(
    'tools/call',
    {name: 'slowPing', arguments: {seconds}},
    access_token,
  )
  console.log(
    `    slowPing ${seconds} s: HTTP ${res.status} after ${
      Date.now() - started
    } ms`,
  )
}
