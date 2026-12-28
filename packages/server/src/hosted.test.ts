/**
 * The hosted Worker in Miniflare: Studio sign-in, the relay's Durable Object
 * and the connector, with a fake Google and fake tabs.
 */
import {
  CLAUDE_CALLBACK,
  CLAUDE_ISSUER,
  FakeTab,
  PUBLIC,
  ROOT,
  WORKER,
  connectorToken,
  mcp,
  popupSignIn,
  s256,
  startHosted,
  studioSession,
  tool,
} from './hosted.harness'
import type {GoogleAccount, Hosted} from './hosted.harness'

jest.setTimeout(60_000)

const REVIEW = 'https://review.test'
const OTHER = 'https://other.test'

const person = (name: string, domain: string): GoogleAccount => ({
  sub: `g-${name.toLowerCase()}`,
  email: `${name.toLowerCase()}@${domain}`,
  name,
  hd: domain,
})
const alice = person('Alice', 'unseen.test')
const bob = person('Bob', 'unseen.test')
const carol = person('Carol', 'other.test')
const stranger = person('Eve', 'stranger.test')
const personal: GoogleAccount = {
  sub: 'g-personal',
  email: 'pat@unseen.test',
  name: 'Pat',
}

let h: Hosted
let adminUnseen: string
let adminOther: string

const state = (r: string) => ({
  sheetsById: {Home: {}},
  revisionHistory: [r],
  definitionVersion: '0.4.0',
})

async function makeAccount(
  id: string,
  domain: string | undefined,
  site: string,
  origin: string,
) {
  const account = await h.api('POST', '/admin/accounts', {
    key: ROOT,
    body: {id},
  })
  expect(account.status).toBe(201)
  const admin = account.adminKey.key as string
  // The rule that makes people members is data, added with the root key.
  if (domain)
    expect(
      await h.api('POST', `/admin/accounts/${id}/domains`, {
        key: ROOT,
        body: {domain},
      }),
    ).toMatchObject({status: 201})
  expect(
    await h.api('POST', '/admin/sites', {
      key: admin,
      body: {id: site, name: site, allowedOrigins: [origin]},
    }),
  ).toMatchObject({status: 201})
  expect(
    await h.api('PATCH', `/admin/sites/${site}`, {
      key: admin,
      body: {mcpEnabled: true},
    }),
  ).toMatchObject({status: 200, site: {mcpEnabled: true}})
  return admin
}

beforeAll(async () => {
  h = await startHosted({
    RELAY_CALL_TIMEOUT_MS: '700',
    RELAY_PERSON_LIMIT_PER_MINUTE: '5',
    RELAY_SITE_LIMIT_PER_MINUTE: '8',
  })
  adminUnseen = await makeAccount('unseen', 'unseen.test', 'web', REVIEW)
  adminOther = await makeAccount('other', 'other.test', 'other-web', OTHER)
  // More sites of the first account: agents off, no origins, and one for
  // the rate limits.
  await h.api('POST', '/admin/sites', {
    key: adminUnseen,
    body: {id: 'quiet', name: 'Quiet', allowedOrigins: [REVIEW]},
  })
  await h.api('POST', '/admin/sites', {
    key: adminUnseen,
    body: {id: 'no-origins', name: 'No origins'},
  })
  await h.api('POST', '/admin/sites', {
    key: adminUnseen,
    body: {id: 'limited', name: 'Limited', allowedOrigins: [REVIEW]},
  })
  await h.api('PATCH', '/admin/sites/limited', {
    key: adminUnseen,
    body: {mcpEnabled: true},
  })
})

afterAll(async () => {
  await h?.dispose()
})

describe('Studio sign-in', () => {
  test('signs a member in, and the session works for its one site', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    expect(s.token).toMatch(/^bs_user_[0-9a-z]{10}_[0-9a-z]{32}$/)
    expect(s.person).toMatchObject({name: 'Alice', email: alice.email})
    expect(s.person.id).toMatch(/^p_/)
    expect(s.person.id).not.toContain('g-alice')

    const info = await h.api('GET', '/sites/web', {
      key: s.token,
      origin: REVIEW,
    })
    expect(info).toMatchObject({
      status: 200,
      site: {id: 'web'},
      key: {kind: 'user', name: 'Alice'},
      person: {id: s.person.id},
      mcpEnabled: true,
    })

    // The author comes from the sign-in, not from the request.
    const saved = await h.api('POST', '/sites/web/projects/Home/versions', {
      key: s.token,
      origin: REVIEW,
      body: {
        state: state('r2'),
        baseState: state('r1'),
        label: 'By session',
        author: {name: 'Mallory', id: 'someone-else'},
      },
    })
    expect(saved).toMatchObject({
      status: 201,
      version: {author: {name: 'Alice', id: s.person.id}},
    })
    expect(
      (await h.api('GET', '/sites/web/projects/Home/versions', {key: s.token}))
        .items,
    ).toHaveLength(1)

    // One site only: not the account's other sites, nothing in admin.
    expect(await h.api('GET', '/sites/quiet', {key: s.token})).toMatchObject({
      status: 403,
    })
    expect(await h.api('GET', '/admin/sites', {key: s.token})).toMatchObject({
      status: 403,
    })
    // And only from the page it was made on.
    expect(
      await h.api('GET', '/sites/web', {
        key: s.token,
        origin: 'https://evil.test',
      }),
    ).toMatchObject({status: 403})

    // Signing out ends it.
    expect(
      await h.api('DELETE', '/sites/web/session', {
        key: s.token,
        origin: REVIEW,
      }),
    ).toMatchObject({status: 200})
    expect(await h.api('GET', '/sites/web', {key: s.token})).toMatchObject({
      status: 401,
    })
  })

  test('a session changes only its own versions; a key changes any', async () => {
    const at = {siteId: 'web', origin: REVIEW}
    const a = await studioSession(h, {...at, account: alice})
    const b = await studioSession(h, {...at, account: bob})
    const c = await studioSession(h, {
      siteId: 'other-web',
      origin: OTHER,
      account: carol,
    })
    const siteKey = (
      await h.api('POST', '/admin/sites/web/keys', {
        key: adminUnseen,
        body: {name: 'Main'},
      })
    ).key.key as string
    const base = '/sites/web/projects/Owned/versions'
    const save = async (key: string, author?: {name: string; id?: string}) =>
      (
        await h.api('POST', base, {
          key,
          body: {
            state: state('r2'),
            baseState: state('r1'),
            label: 'v',
            author,
          },
        })
      ).version.id as string
    const attempts = [
      ['PATCH', '', {label: 'new'}],
      ['PATCH', '', {note: 'new'}],
      ['PATCH', '', {status: 'merged', label: 'new'}],
      ['DELETE', '', undefined],
      ['POST', '/restore', undefined],
    ] as const
    const statuses = async (key: string, id: string) => {
      const out: number[] = []
      for (const [method, suffix, body] of attempts)
        out.push(
          (await h.api(method, `${base}/${id}${suffix}`, {key, body})).status,
        )
      return out
    }
    const allowed = [200, 200, 200, 200, 200]
    const refused = [403, 403, 403, 403, 403]

    const byAlice = await save(a.token)
    const byBob = await save(b.token)
    // Saved with a key: no author id, even under a signed-in person's name.
    const byKey = await save(siteKey, {name: 'Alice'})

    expect(await statuses(a.token, byAlice)).toEqual(allowed)
    expect(await statuses(a.token, byBob)).toEqual(refused)
    expect(await statuses(a.token, byKey)).toEqual(refused)
    // Another account's session doesn't reach the site at all.
    expect(await statuses(c.token, byAlice)).toEqual(refused)

    // Refusals say why and changed nothing.
    expect(
      await h.api('DELETE', `${base}/${byBob}`, {key: a.token}),
    ).toMatchObject({
      error: 'forbidden',
      message: expect.stringContaining('only delete versions you saved'),
    })
    expect(
      await h.api('GET', `${base}/${byBob}`, {key: a.token}),
    ).toMatchObject({status: 200, version: {label: 'v', status: 'open'}})

    // A deleted version of someone else's stays deleted.
    await h.api('DELETE', `${base}/${byBob}`, {key: b.token})
    expect(
      await h.api('POST', `${base}/${byBob}/restore`, {key: a.token}),
    ).toMatchObject({status: 403})
    await h.api('POST', `${base}/${byBob}/restore`, {key: b.token})

    // Marking merged or dismissed isn't renaming: open to everyone.
    expect(
      await h.api('PATCH', `${base}/${byBob}`, {
        key: a.token,
        body: {status: 'dismissed'},
      }),
    ).toMatchObject({status: 200, version: {status: 'dismissed', label: 'v'}})

    for (const key of [siteKey, adminUnseen])
      for (const id of [byAlice, byBob, byKey])
        expect(await statuses(key, id)).toEqual(allowed)
  })

  test('publish requests name the signed-in person, who withdraws only their own', async () => {
    const at = {siteId: 'web', origin: REVIEW}
    const a = await studioSession(h, {...at, account: alice})
    const b = await studioSession(h, {...at, account: bob})
    const base = '/sites/web/projects/Requests/versions'
    const {version} = await h.api('POST', base, {
      key: b.token,
      body: {state: state('r2'), baseState: state('r1'), label: 'v'},
    })
    const request = `${base}/${version.id}/request`

    // Anyone may ask for any version; the name in the body is ignored.
    const asked = await h.api('POST', request, {
      key: a.token,
      body: {by: {name: 'Somebody else'}},
    })
    expect(asked).toMatchObject({status: 200})
    expect(asked.version.request.by).toMatchObject({
      id: expect.any(String),
      name: expect.stringContaining('Alice'),
    })
    expect(
      (await h.api('GET', '/sites/web/requests', {key: b.token})).items,
    ).toEqual([asked.version])

    expect(await h.api('DELETE', request, {key: b.token})).toMatchObject({
      status: 403,
      message: expect.stringContaining('only withdraw requests you made'),
    })
    expect(await h.api('DELETE', request, {key: a.token})).toMatchObject({
      status: 200,
    })

    const answered = await h.api('PATCH', `${base}/${version.id}`, {
      key: b.token,
      body: {status: 'merged', by: {name: 'Somebody else'}},
    })
    expect(answered.version.resolution.by).toEqual(version.author)
  })

  test('a site key cannot sign out and a made-up session is refused', async () => {
    const key = (
      await h.api('POST', '/admin/sites/web/keys', {
        key: adminUnseen,
        body: {name: 'Reviewers'},
      })
    ).key.key
    expect(await h.api('DELETE', '/sites/web/session', {key})).toMatchObject({
      status: 400,
    })
    expect(
      await h.api('GET', '/sites/web', {
        key: 'bs_user_abcdefghij_abcdefghijklmnopqrstuvwxyzabcdef',
      }),
    ).toMatchObject({status: 401})
  })

  test('refuses origins the site does not list, and sites that list none', async () => {
    const wrong = await popupSignIn(h, {
      siteId: 'web',
      origin: 'https://evil.test',
      account: alice,
    })
    expect(wrong.first.status).toBe(403)
    expect(wrong.first.headers.get('location')).toBeNull()
    expect(await wrong.first.text()).not.toContain('postMessage')

    for (const siteId of ['no-origins', 'nope'])
      expect(
        (await popupSignIn(h, {siteId, origin: REVIEW, account: alice})).first
          .status,
      ).toBe(403)
  })

  test('a wildcard origin works, and its session stays on the exact page origin', async () => {
    expect(
      await h.api('POST', '/admin/sites', {
        key: adminUnseen,
        body: {
          id: 'wild',
          name: 'Wild',
          allowedOrigins: ['http://localhost:*'],
        },
      }),
    ).toMatchObject({status: 201})
    const origin = 'http://localhost:8083'
    const s = await studioSession(h, {siteId: 'wild', origin, account: alice})
    const from = async (o: string) =>
      (await h.api('GET', '/sites/wild', {key: s.token, origin: o})).status
    expect(await from(origin)).toBe(200)
    expect(await from('http://localhost:8084')).toBe(403)
    const evil = await popupSignIn(h, {
      siteId: 'wild',
      origin: 'http://localhost.evil.test',
      account: alice,
    })
    expect(evil.first.status).toBe(403)
  })

  test('refuses bad state, a missing cookie and a reused attempt', async () => {
    const start = (state: string) =>
      h.fetch(
        `${WORKER}/v1/sites/web/sign-in?${new URLSearchParams({
          origin: REVIEW,
          state,
          code_challenge: s256('v'.repeat(43)),
        })}`,
      )
    const callback = (query: Record<string, string>, headers = {}) =>
      h.fetch(`${WORKER}/v1/sign-in/callback?${new URLSearchParams(query)}`, {
        headers,
      })
    expect((await start('x')).status).toBe(400)

    const first = await start('state-state-1')
    const attempt = new URL(first.headers.get('location')!).searchParams.get(
      'state',
    )!
    const cookie = first.headers.get('set-cookie')!.split(';')[0]
    const code = h.google.approve(first.headers.get('location')!, alice)

    // Unknown state, then the right state without the popup's cookie.
    expect((await callback({code, state: 'unknown'}, {cookie})).status).toBe(
      400,
    )
    const before = h.google.tokenRequests
    expect((await callback({code, state: attempt})).status).toBe(400)
    expect(h.google.tokenRequests).toBe(before)
    // The try above spent the attempt: even the right cookie can't revive it.
    expect((await callback({code, state: attempt}, {cookie})).status).toBe(400)

    // A fresh attempt works once, never twice.
    const again = await start('state-state-2')
    const attempt2 = new URL(again.headers.get('location')!).searchParams.get(
      'state',
    )!
    const cookie2 = again.headers.get('set-cookie')!.split(';')[0]
    const code2 = h.google.approve(again.headers.get('location')!, alice)
    expect(
      (await callback({code: code2, state: attempt2}, {cookie: cookie2}))
        .status,
    ).toBe(200)
    expect(
      (await callback({code: code2, state: attempt2}, {cookie: cookie2}))
        .status,
    ).toBe(400)
  })

  test('the popup tells only the checked origin, and says why it failed', async () => {
    const ok = await popupSignIn(h, {
      siteId: 'web',
      origin: REVIEW,
      account: bob,
    })
    expect(ok.targetOrigin).toBe(REVIEW)
    expect(ok.message).toMatchObject({
      type: 'backstage-sign-in',
      state: ok.state,
      ok: true,
    })
    // Another account's person, a stranger's Workspace, a personal account.
    for (const account of [carol, stranger, personal]) {
      const r = await popupSignIn(h, {siteId: 'web', origin: REVIEW, account})
      expect(r.targetOrigin).toBe(REVIEW)
      expect(r.message).toEqual({
        type: 'backstage-sign-in',
        state: r.state,
        ok: false,
        error: 'no-access',
      })
    }
    // Nobody is recorded for people who belong nowhere.
    const rows = await h.db.prepare('SELECT email FROM people').all()
    const emails = rows.results.map((r: any) => r.email)
    expect(emails).not.toContain(stranger.email)
    expect(emails).not.toContain(personal.email)
  })

  test('the code works once, from the right page, with the right verifier', async () => {
    const exchange = (
      popup: Awaited<ReturnType<typeof popupSignIn>>,
      options: {origin?: string; verifier?: string; site?: string} = {},
    ) =>
      h.api('POST', `/sites/${options.site ?? 'web'}/session`, {
        origin: options.origin ?? REVIEW,
        body: {
          code: popup.message!.code,
          codeVerifier: options.verifier ?? popup.verifier,
        },
      })
    const fresh = () =>
      popupSignIn(h, {siteId: 'web', origin: REVIEW, account: alice})

    const reused = await fresh()
    expect(await exchange(reused)).toMatchObject({status: 201})
    expect(await exchange(reused)).toMatchObject({
      status: 401,
      error: 'unauthorized',
    })

    expect(
      await exchange(await fresh(), {origin: 'https://evil.test'}),
    ).toMatchObject({status: 403})
    expect(
      await exchange(await fresh(), {verifier: 'x'.repeat(43)}),
    ).toMatchObject({status: 401})
    // A code for one site is no good for another.
    expect(await exchange(await fresh(), {site: 'quiet'})).toMatchObject({
      status: 403,
    })
    // And it needs a page: no Origin header, no session.
    const noOrigin = await fresh()
    expect(
      await h.api('POST', '/sites/web/session', {
        body: {code: noOrigin.message!.code, codeVerifier: noOrigin.verifier},
      }),
    ).toMatchObject({status: 400})
  })

  test('an expired code is refused', async () => {
    const popup = await popupSignIn(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    await h.db
      .prepare('UPDATE sign_in_codes SET expires_at = ?')
      .bind(new Date(Date.now() - 1000).toISOString())
      .run()
    expect(
      await h.api('POST', '/sites/web/session', {
        origin: REVIEW,
        body: {code: popup.message!.code, codeVerifier: popup.verifier},
      }),
    ).toMatchObject({status: 401})
  })

  test('only the secret hash of a session is stored', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    const rows = await h.db.prepare('SELECT * FROM studio_sessions').all()
    const dump = JSON.stringify(rows.results)
    expect(dump).not.toContain(s.token.split('_')[3])
  })

  test("removing a membership ends the person's sessions at once", async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: person('Dave', 'unseen.test'),
    })
    expect(await h.api('GET', '/sites/web', {key: s.token})).toMatchObject({
      status: 200,
    })
    await h.db
      .prepare('DELETE FROM memberships WHERE person_id = ?')
      .bind(s.person.id)
      .run()
    expect(await h.api('GET', '/sites/web', {key: s.token})).toMatchObject({
      status: 403,
    })
  })

  test('which domains belong to an account is data, set with the root key', async () => {
    const admin = await makeAccount('late', undefined, 'late-web', REVIEW)
    const lee = person('Lee', 'late.test')
    const signIn = () =>
      popupSignIn(h, {siteId: 'late-web', origin: REVIEW, account: lee})
    // No domain row: no way in.
    expect((await signIn()).message).toMatchObject({
      ok: false,
      error: 'no-access',
    })
    // Neither an account's admin key nor anyone else can add one.
    expect(
      await h.api('POST', '/admin/accounts/late/domains', {
        key: admin,
        body: {domain: 'late.test'},
      }),
    ).toMatchObject({status: 403})
    expect(
      await h.api('POST', '/admin/accounts/late/domains', {
        key: ROOT,
        body: {domain: 'late.test'},
      }),
    ).toMatchObject({status: 201})
    // A domain belongs to one account.
    expect(
      await h.api('POST', '/admin/accounts/unseen/domains', {
        key: ROOT,
        body: {domain: 'late.test'},
      }),
    ).toMatchObject({status: 409})
    expect((await signIn()).message).toMatchObject({ok: true})
    expect(
      await h.api('GET', '/admin/accounts/late/domains', {key: ROOT}),
    ).toMatchObject({domains: ['late.test']})
  })
})

describe('the people in an account', () => {
  const members = async (account = 'unseen') =>
    (await h.api('GET', `/admin/accounts/${account}/members`, {key: ROOT}))
      .members as Array<{
      personId: string
      name: string
      email: string
      role: string
      joinedAt: string
    }>
  const remove = (personId: string, account = 'unseen', key = ROOT) =>
    h.api(
      'DELETE',
      `/admin/accounts/${account}/members/${encodeURIComponent(personId)}`,
      {key},
    )

  test('lists them, for the root key only', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: person('Finn', 'unseen.test'),
    })
    const listed = await members()
    expect(listed.find((m) => m.personId === s.person.id)).toMatchObject({
      name: 'Finn',
      email: 'finn@unseen.test',
      role: 'member',
    })
    expect(listed.map((m) => m.email)).toEqual(
      [...listed.map((m) => m.email)].sort(),
    )
    // Not another account's people.
    expect(await members('other')).not.toContainEqual(
      expect.objectContaining({personId: s.person.id}),
    )

    const path = '/admin/accounts/unseen/members'
    for (const key of [adminUnseen, adminOther, s.token])
      expect(await h.api('GET', path, {key})).toMatchObject({status: 403})
    expect(await h.api('GET', path, {key: undefined})).toMatchObject({
      status: 401,
    })
    expect(
      await h.api('GET', '/admin/accounts/nope/members', {key: ROOT}),
    ).toMatchObject({status: 404})
  })

  test('removing someone takes the membership and ends their sessions, tabs and agent access', async () => {
    const fay = person('Fay', 'unseen.test')
    const web = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: fay,
    })
    const quiet = await studioSession(h, {
      siteId: 'quiet',
      origin: REVIEW,
      account: fay,
    })
    const tab = new FakeTab(h, 'fay-tab')
    expect(
      (await tab.connect({siteId: 'web', session: web.token, origin: REVIEW}))
        .status,
    ).toBe(101)
    const {token: agent} = await connectorToken(h, fay)
    expect((await mcp(h, agent!, 'tools/list')).status).toBe(200)
    // Fay is in a second account too, which this must leave alone.
    await h.db
      .prepare(
        'INSERT INTO memberships (account_id, person_id, role, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind('other', web.person.id, 'member', new Date().toISOString())
      .run()
    const elsewhere = await studioSession(h, {
      siteId: 'other-web',
      origin: OTHER,
      account: fay,
    })

    // Only the root key.
    for (const key of [adminUnseen, adminOther, web.token])
      expect(await remove(web.person.id, 'unseen', key)).toMatchObject({
        status: 403,
      })
    expect((await members()).map((m) => m.personId)).toContain(web.person.id)

    const removed = await remove(web.person.id)
    expect(removed).toMatchObject({
      status: 200,
      removed: {personId: web.person.id, name: 'Fay', email: fay.email},
      sessionsEnded: 2,
      // Their domain is still listed, so they can come back.
      rejoinsThrough: 'unseen.test',
    })
    expect((await members()).map((m) => m.personId)).not.toContain(
      web.person.id,
    )

    // Their tab closes, and both sessions are revoked: over for good.
    await tab.until(() => !!tab.closed)
    expect(tab.closed!.code).toBe(4403)
    for (const s of [web, quiet])
      expect(
        await h.api('GET', `/sites/${s === web ? 'web' : 'quiet'}`, {
          key: s.token,
        }),
      ).toMatchObject({status: 401})
    const live = await h.api('GET', '/admin/sites/web/sessions', {
      key: adminUnseen,
    })
    expect(live.sessions.map((x: any) => x.person.id)).not.toContain(
      web.person.id,
    )
    // The other account's session, and the agent token (Fay still belongs
    // there), keep working.
    expect(
      await h.api('GET', '/sites/other-web', {key: elsewhere.token}),
    ).toMatchObject({status: 200})
    expect((await mcp(h, agent!, 'tools/list')).status).toBe(200)

    // Signing in again makes them a member again, but the old sessions
    // stay dead: they are not brought back to life.
    const again = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: fay,
    })
    expect(again.person.id).toBe(web.person.id)
    expect((await members()).map((m) => m.personId)).toContain(web.person.id)
    expect(await h.api('GET', '/sites/web', {key: web.token})).toMatchObject({
      status: 401,
    })
    expect(await h.api('GET', '/sites/web', {key: again.token})).toMatchObject({
      status: 200,
    })

    // A second removal finds nobody.
    expect(await remove(web.person.id)).toMatchObject({status: 200})
    expect(await remove(web.person.id)).toMatchObject({status: 404})
  })

  test('a connector token is refused at once when its person was in only that account', async () => {
    const gus = person('Gus', 'unseen.test')
    const {token} = await connectorToken(h, gus)
    expect((await mcp(h, token!, 'tools/list')).status).toBe(200)
    const [{personId}] = (await members()).filter((m) => m.name === 'Gus')
    expect(await remove(personId)).toMatchObject({status: 200})
    expect((await mcp(h, token!, 'tools/list')).status).toBe(403)
  })

  test('says so when nobody is left to let back in', async () => {
    // The domain is unlisted first: removal is then final.
    const admin = await makeAccount('brief', 'brief.test', 'brief-web', REVIEW)
    expect(admin).toBeTruthy()
    const ivy = person('Ivy', 'brief.test')
    const s = await studioSession(h, {
      siteId: 'brief-web',
      origin: REVIEW,
      account: ivy,
    })
    await h.api('DELETE', '/admin/accounts/brief/domains/brief.test', {
      key: ROOT,
    })
    expect(await remove(s.person.id, 'brief')).toMatchObject({
      status: 200,
      rejoinsThrough: null,
    })
    expect(
      (
        await popupSignIn(h, {
          siteId: 'brief-web',
          origin: REVIEW,
          account: ivy,
        })
      ).message,
    ).toMatchObject({ok: false, error: 'no-access'})
  })

  test('an unknown person, or one from another account, is a 404', async () => {
    const carolId = (await members('other')).find(
      (m) => m.name === 'Carol',
    )!.personId
    for (const [personId, account] of [
      ['p_doesnotexist', 'unseen'],
      [carolId, 'unseen'],
    ])
      expect(await remove(personId, account)).toMatchObject({status: 404})
    expect(await remove(carolId, 'nope')).toMatchObject({status: 404})
    // Nothing happened to Carol.
    expect((await members('other')).map((m) => m.personId)).toContain(carolId)
  })

  test('two people can share an email: each is listed, and removed by person id', async () => {
    const holder = (sub: string): GoogleAccount => ({
      sub,
      email: 'hal@unseen.test',
      name: 'Hal',
      hd: 'unseen.test',
    })
    const first = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: holder('g-hal-1'),
    })
    const second = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: holder('g-hal-2'),
    })
    expect(first.person.id).not.toBe(second.person.id)
    const hals = (await members()).filter((m) => m.email === 'hal@unseen.test')
    expect(hals.map((m) => m.personId).sort()).toEqual(
      [first.person.id, second.person.id].sort(),
    )

    expect(await remove(first.person.id)).toMatchObject({status: 200})
    expect(
      (await members())
        .filter((m) => m.email === 'hal@unseen.test')
        .map((m) => m.personId),
    ).toEqual([second.person.id])
    // The other one's session is untouched.
    expect(await h.api('GET', '/sites/web', {key: second.token})).toMatchObject(
      {status: 200},
    )
  })
})

describe('the relay', () => {
  test('refuses a shared key, a missing or wrong origin, and a site with agents off', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    const siteKey = (
      await h.api('POST', '/admin/sites/web/keys', {
        key: adminUnseen,
        body: {name: 'K'},
      })
    ).key.key
    const refused = async (
      options: Partial<Parameters<FakeTab['connect']>[0]>,
    ) =>
      (
        await new FakeTab(h, 'x').connect({
          siteId: 'web',
          session: s.token,
          origin: REVIEW,
          ...options,
        })
      ).status

    expect(await refused({session: siteKey})).toBe(403)
    expect(await refused({origin: null})).toBe(403)
    expect(await refused({origin: 'https://evil.test'})).toBe(403)
    expect(await refused({protocols: ['backstage-relay.v1']})).toBe(401)
    expect(
      await refused({session: 'bs_user_aaaaaaaaaa_' + 'a'.repeat(32)}),
    ).toBe(401)
    // A session for another site.
    expect(await refused({siteId: 'other-web'})).toBe(403)
    // Agents off for the site.
    const quiet = await studioSession(h, {
      siteId: 'quiet',
      origin: REVIEW,
      account: alice,
    })
    expect(await refused({siteId: 'quiet', session: quiet.token})).toBe(403)
    // Not a WebSocket.
    expect(
      (
        await h.fetch(`${WORKER}/v1/sites/web/relay`, {
          headers: {origin: REVIEW},
        })
      ).status,
    ).toBe(426)
  })

  test('closes the socket when the session is revoked or signed out, or agents are turned off', async () => {
    const connect = async (account: GoogleAccount, id: string) => {
      const s = await studioSession(h, {siteId: 'web', origin: REVIEW, account})
      const tab = new FakeTab(h, id)
      expect(
        (await tab.connect({siteId: 'web', session: s.token, origin: REVIEW}))
          .status,
      ).toBe(101)
      return {s, tab}
    }

    // Revoked on the admin page.
    const a = await connect(alice, 'rev-a')
    const live = await h.api('GET', '/admin/sites/web/sessions', {
      key: adminUnseen,
    })
    const mine = live.sessions.find((x: any) => x.person.id === a.s.person.id)
    expect(mine).toMatchObject({origin: REVIEW, person: {name: 'Alice'}})
    // Another account's admin can't revoke it.
    expect(
      await h.api('DELETE', `/admin/sites/web/sessions/${mine.id}`, {
        key: adminOther,
      }),
    ).toMatchObject({status: 404})
    expect(a.tab.closed).toBeUndefined()
    expect(
      await h.api('DELETE', `/admin/sites/web/sessions/${mine.id}`, {
        key: adminUnseen,
      }),
    ).toMatchObject({status: 200})
    await a.tab.until(() => !!a.tab.closed)
    expect(a.tab.closed!.code).toBe(4403)

    // Signed out by the person.
    const b = await connect(alice, 'rev-b')
    await h.api('DELETE', '/sites/web/session', {key: b.s.token})
    await b.tab.until(() => !!b.tab.closed)
    expect(b.tab.closed!.code).toBe(4403)

    // Agents turned off: every socket of the site closes.
    const c = await connect(alice, 'rev-c')
    const d = await connect(bob, 'rev-d')
    expect(
      await h.api('PATCH', '/admin/sites/web', {
        key: adminUnseen,
        body: {mcpEnabled: false},
      }),
    ).toMatchObject({status: 200})
    await Promise.all([
      c.tab.until(() => !!c.tab.closed),
      d.tab.until(() => !!d.tab.closed),
    ])
    expect([c.tab.closed!.code, d.tab.closed!.code]).toEqual([4403, 4403])
    expect(
      (
        await new FakeTab(h, 'again').connect({
          siteId: 'web',
          session: c.s.token,
          origin: REVIEW,
        })
      ).status,
    ).toBe(403)
    // The session still works for versions: only agents are off.
    expect(
      await h.api('GET', '/sites/web', {key: c.s.token, origin: REVIEW}),
    ).toMatchObject({status: 200})
    await h.api('PATCH', '/admin/sites/web', {
      key: adminUnseen,
      body: {mcpEnabled: true},
    })
  })

  test('closes a tab that sends rubbish', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    const tab = new FakeTab(h, 'rubbish')
    await tab.connect({siteId: 'web', session: s.token, origin: REVIEW})
    tab.send('{"type":"result","callId":"a"}')
    await tab.until(() => !!tab.closed)
    expect(tab.closed!.code).toBe(4400)
  })
})

describe('the connector', () => {
  test('discovery, and a 401 that points at it', async () => {
    const res = await mcp(h, undefined, 'initialize', {})
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toContain(
      `resource_metadata="${PUBLIC}/`,
    )
    const meta = await (
      await h.fetch(`${PUBLIC}/.well-known/oauth-authorization-server`)
    ).json()
    expect(meta).toMatchObject({issuer: PUBLIC})
  })

  test('the consent page names who gets access, escaped, and locked down', async () => {
    const authorize = async (name: string, redirectUri: string) => {
      const client = (await (
        await h.fetch(PUBLIC + '/oauth/register', {
          method: 'POST',
          body: {
            client_name: name,
            redirect_uris: [redirectUri],
            token_endpoint_auth_method: 'none',
          },
        })
      ).json()) as any
      return (redirect = redirectUri) =>
        h.fetch(
          `${PUBLIC}/oauth/authorize?${new URLSearchParams({
            response_type: 'code',
            client_id: client.client_id,
            redirect_uri: redirect,
            scope: 'studio',
            state: 's',
            code_challenge: s256('v'.repeat(43)),
            code_challenge_method: 'S256',
          })}`,
        )
    }
    const open = await authorize(
      '<script>alert(1)</script>',
      'https://agent.test/callback',
    )
    const page = await open()
    const html = await page.text()
    expect(page.status).toBe(200)
    expect(html).not.toContain('<script')
    expect(html).toContain('Connect &#60;script&#62;')
    expect(html).toContain('agent.test')
    expect(html).toContain('Not verified')
    expect(html).not.toContain('on your computer')
    const csp = page.headers.get('content-security-policy')!
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('script-src')
    expect(page.headers.get('cache-control')).toBe('no-store')

    // An address the app didn't register gets a page, not a redirect.
    const wrong = await open('https://evil.test/callback')
    expect(wrong.status).toBe(400)
    expect(wrong.headers.get('location')).toBeNull()
    expect(await wrong.text()).toContain('Couldn&#39;t connect')

    const local = await authorize('Local', 'http://127.0.0.1:4000/callback')
    expect(await (await local()).text()).toContain('an app on your computer')
  })

  test('approving takes the cookie from the page that asked, and works once', async () => {
    const client = (await (
      await h.fetch(PUBLIC + '/oauth/register', {
        method: 'POST',
        body: {
          client_name: 'Agent',
          redirect_uris: ['https://agent.test/callback'],
          token_endpoint_auth_method: 'none',
        },
      })
    ).json()) as any
    const url = `${PUBLIC}/oauth/authorize?${new URLSearchParams({
      response_type: 'code',
      client_id: client.client_id,
      redirect_uri: 'https://agent.test/callback',
      scope: 'studio',
      state: 's',
      code_challenge: s256('v'.repeat(43)),
      code_challenge_method: 'S256',
    })}`
    const page = await h.fetch(url)
    const cookie = page.headers.get('set-cookie')!.split(';')[0]
    const handle = /name="handle" value="([^"]+)"/.exec(await page.text())![1]
    const approve = (headers: Record<string, string>) =>
      h.fetch(url, {
        method: 'POST',
        headers: {origin: PUBLIC, ...headers},
        body: new URLSearchParams({handle, decision: 'approve'}),
      })
    expect((await approve({})).status).toBe(400)
    const ok = await approve({cookie})
    expect(ok.status).toBe(302)
    expect(ok.headers.get('location')).toContain('accounts.google.com')
    expect((await approve({cookie})).status).toBe(400)
  })

  test('refuses Google accounts that belong nowhere', async () => {
    expect(await connectorToken(h, stranger)).toEqual({denied: 'access_denied'})
    expect(await connectorToken(h, personal)).toEqual({denied: 'access_denied'})
  })

  test('has the local tools plus the session tools, and no saveVersion', async () => {
    const {token} = await connectorToken(h, alice)
    const list = await mcp(h, token, 'tools/list')
    const names = list.result.tools.map((t: any) => t.name)
    expect(names).toEqual(
      expect.arrayContaining(['listSessions', 'useSession', 'describeProject']),
    )
    expect(names).not.toContain('saveVersion')
    const init = await mcp(h, token, 'initialize', {
      protocolVersion: '2025-11-25',
      clientInfo: {name: 'Test Agent'},
    })
    expect(init.result).toMatchObject({
      protocolVersion: '2025-11-25',
      serverInfo: {name: 'backstage'},
    })
  })

  test("people in one account never see each other's tabs, nor do accounts", async () => {
    const connect = async (
      who: GoogleAccount,
      siteId: string,
      origin: string,
      tabId: string,
    ) => {
      const s = await studioSession(h, {siteId, origin, account: who})
      const tab = new FakeTab(h, tabId)
      await tab.connect({siteId, session: s.token, origin})
      return tab
    }
    const tabs = {
      alice: await connect(alice, 'web', REVIEW, 'tab-alice'),
      bob: await connect(bob, 'web', REVIEW, 'tab-bob'),
      carol: await connect(carol, 'other-web', OTHER, 'tab-carol'),
    }
    const agent = {
      alice: (await connectorToken(h, alice, 'Alice agent')).token!,
      bob: (await connectorToken(h, bob)).token!,
      carol: (await connectorToken(h, carol)).token!,
    }

    for (const who of ['alice', 'bob', 'carol'] as const) {
      const listed = await tool(h, agent[who], 'listSessions')
      expect(listed.value.sessions.map((s: any) => s.sessionId)).toEqual([
        `tab-${who}`,
      ])
      expect(listed.value.sessions[0]).toMatchObject({
        selected: true,
        siteId: who === 'carol' ? 'other-web' : 'web',
      })
      const called = await tool(h, agent[who], 'describeProject', {
        projectId: 'Home',
      })
      expect(called.value).toEqual({
        handledBy: `tab-${who}`,
        name: 'describeProject',
      })
    }
    // The agent's own name reaches the tab, and each call reached one tab.
    expect(tabs.alice.calls[0].agent).toEqual({name: 'Alice agent'})
    for (const t of Object.values(tabs)) expect(t.calls).toHaveLength(1)

    // Choosing another person's or another account's tab: unknown.
    for (const [who, other] of [
      ['alice', 'tab-bob'],
      ['alice', 'tab-carol'],
      ['carol', 'tab-alice'],
    ] as const)
      expect(
        await tool(h, agent[who], 'useSession', {sessionId: other}),
      ).toMatchObject({isError: true, value: {code: 'UNKNOWN_SESSION'}})
    expect(
      await tool(h, agent.alice, 'useSession', {sessionId: 'tab-alice'}),
    ).toMatchObject({isError: false, value: {selected: 'tab-alice'}})
    for (const t of Object.values(tabs)) {
      expect(t.calls).toHaveLength(1)
      t.close()
    }
  })

  test('goes to the chosen tab, else the last focused', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: alice,
    })
    const older = new FakeTab(h, 'older')
    const newer = new FakeTab(h, 'newer')
    await older.connect({siteId: 'web', session: s.token, origin: REVIEW})
    await newer.connect({siteId: 'web', session: s.token, origin: REVIEW})
    const info = (title: string, focusedAt: number) =>
      JSON.stringify({
        type: 'info',
        info: {
          pageUrl: `https://review.test/${title}`,
          title,
          projects: [],
          focusedAt,
        },
      })
    older.send(info('o', 100))
    newer.send(info('n', 200))
    const {token} = await connectorToken(h, alice)
    // The info messages are in flight: wait until the listing shows them.
    for (let i = 0; i < 40; i++) {
      const l = await tool(h, token!, 'listSessions')
      if (l.value.sessions.some((x: any) => x.focusedAt === 200)) break
      await new Promise((r) => setTimeout(r, 50))
    }
    const selected = async () =>
      (await tool(h, token!, 'listSessions')).value.sessions.find(
        (x: any) => x.selected,
      ).sessionId
    expect(await selected()).toBe('newer')
    await tool(h, token!, 'useSession', {sessionId: 'older'})
    expect(await selected()).toBe('older')
    older.close()
    newer.close()
  })

  test('a call the tab never answers fails with TIMEOUT, before the proxy gives up', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: bob,
    })
    const tab = new FakeTab(h, 'silent')
    tab.answer = () => undefined
    await tab.connect({siteId: 'web', session: s.token, origin: REVIEW})
    const {token} = await connectorToken(h, bob)
    const started = Date.now()
    const res = await tool(h, token!, 'describeProject', {})
    expect(res).toMatchObject({isError: true, value: {code: 'TIMEOUT'}})
    expect(Date.now() - started).toBeGreaterThanOrEqual(600)
    expect(Date.now() - started).toBeLessThan(5000)
    expect(tab.calls[0].timeoutMs).toBe(700)
    tab.close()
  })

  test('a tab that closes mid-call, and no tab at all', async () => {
    const s = await studioSession(h, {
      siteId: 'web',
      origin: REVIEW,
      account: bob,
    })
    const tab = new FakeTab(h, 'vanishing')
    tab.answer = () => {
      tab.close()
      return undefined
    }
    await tab.connect({siteId: 'web', session: s.token, origin: REVIEW})
    const {token} = await connectorToken(h, bob)
    expect(await tool(h, token!, 'describeProject', {})).toMatchObject({
      isError: true,
      value: {code: 'SESSION_GONE'},
    })
    await new Promise((r) => setTimeout(r, 300))
    expect(await tool(h, token!, 'describeProject', {})).toMatchObject({
      isError: true,
      value: {code: 'NO_SESSION'},
    })
  })

  test('limits calls per person and per site', async () => {
    const setups: Array<{tab: FakeTab; token: string}> = []
    for (const name of ['L1', 'L2']) {
      const account = person(name, 'unseen.test')
      const s = await studioSession(h, {
        siteId: 'limited',
        origin: REVIEW,
        account,
      })
      const tab = new FakeTab(h, `limited-${name}`)
      await tab.connect({siteId: 'limited', session: s.token, origin: REVIEW})
      setups.push({tab, token: (await connectorToken(h, account)).token!})
    }
    const call = (i: number) => tool(h, setups[i].token, 'describeProject', {})
    // 5 a minute each: the sixth is turned away and never reaches the tab.
    for (let n = 0; n < 5; n++) expect((await call(0)).isError).toBe(false)
    expect(await call(0)).toMatchObject({
      isError: true,
      value: {code: 'RATE_LIMITED'},
    })
    expect(setups[0].tab.calls).toHaveLength(5)
    // The site allows 8 in all: 3 more, then the second person is stopped
    // although they are well under their own 5.
    for (let n = 0; n < 3; n++) expect((await call(1)).isError).toBe(false)
    expect(await call(1)).toMatchObject({
      isError: true,
      value: {code: 'RATE_LIMITED'},
    })
    expect(setups[1].tab.calls).toHaveLength(3)
    for (const {tab} of setups) tab.close()
  })

  test('keeps an audit log of who called what, never the arguments', async () => {
    const rows = (
      await h.db.prepare('SELECT * FROM audit_log ORDER BY id').all()
    ).results as any[]
    expect(rows.length).toBeGreaterThan(5)
    const call = rows.find(
      (r) => r.tool === 'describeProject' && r.outcome === 'ok',
    )
    expect(call).toMatchObject({
      site_id: expect.any(String),
      person_id: expect.stringMatching(/^p_/),
    })
    expect(Date.parse(call.at)).toBeGreaterThan(0)
    expect(rows.map((r) => r.outcome)).toEqual(
      expect.arrayContaining([
        'ok',
        'TIMEOUT',
        'RATE_LIMITED',
        'UNKNOWN_SESSION',
      ]),
    )
    expect(JSON.stringify(rows)).not.toContain('projectId')
  })
})

describe("Claude's organisation auto-connect", () => {
  const frank = person('Frank', 'unseen.test')
  const signIn = (account: GoogleAccount, siteId = 'web', origin = REVIEW) =>
    studioSession(h, {siteId, origin, account})
  const claudeOf = async (token: string) =>
    (await h.api('GET', '/sites/web', {key: token, origin: REVIEW})).claude
  const connect = (claims: Record<string, unknown>, forged = false) =>
    h.claude.exchange(h, h.claude.assertion(claims, forged))
  const route = '/admin/accounts/unseen/issuers'

  test('Studio is told only what the server has seen', async () => {
    const grace = person('Grace', 'unseen.test')
    const {token} = await signIn(grace)
    // Her Workspace domain alone says nothing.
    expect(await claudeOf(token)).toBeUndefined()
    // Nor does another agent, whatever it calls itself.
    await connectorToken(h, grace, 'Claude')
    expect(await claudeOf(token)).toBeUndefined()
    await connectorToken(h, grace, 'Claude', CLAUDE_CALLBACK)
    expect(await claudeOf(token)).toBe('connected')
    // It's about her: not a colleague, and not a shared key.
    expect(await claudeOf((await signIn(frank)).token)).toBeUndefined()
    const {key} = (
      await h.api('POST', '/admin/sites/web/keys', {
        key: adminUnseen,
        body: {name: 'k'},
      })
    ).key
    expect(await claudeOf(key)).toBeUndefined()
  })

  test('nothing is trusted until the root key adds the issuer', async () => {
    await signIn(frank)
    expect(await connect({email: frank.email})).toMatchObject({
      status: 400,
      error: 'invalid_grant',
    })
    expect(
      await h.api('POST', route, {
        key: adminUnseen,
        body: {issuer: CLAUDE_ISSUER},
      }),
    ).toMatchObject({status: 403})
    for (const issuer of [
      'https://evil.test/issuers/x',
      'http://identity.anthropic.com/issuers/x',
      'https://identity.anthropic.com.evil.test/issuers/x',
      'https://identity.anthropic.com/issuers/x/y',
      'https://identity.anthropic.com/issuers/',
    ])
      expect(
        await h.api('POST', route, {key: ROOT, body: {issuer}}),
      ).toMatchObject({status: 400})
    expect(
      await h.api('POST', route, {key: ROOT, body: {issuer: CLAUDE_ISSUER}}),
    ).toMatchObject({status: 201})
    // One account per issuer.
    expect(
      await h.api('POST', '/admin/accounts/other/issuers', {
        key: ROOT,
        body: {issuer: CLAUDE_ISSUER},
      }),
    ).toMatchObject({status: 409})
    expect(await h.api('GET', route, {key: ROOT})).toMatchObject({
      issuers: [CLAUDE_ISSUER],
    })
  })

  test('advertises the grant and signs a member in with no page', async () => {
    const meta = (await (
      await h.fetch(`${PUBLIC}/.well-known/oauth-authorization-server`)
    ).json()) as any
    expect(meta.grant_types_supported).toContain(
      'urn:ietf:params:oauth:grant-type:jwt-bearer',
    )
    const s = await signIn(frank)
    expect(await claudeOf(s.token)).toBe('automatic')
    const tab = new FakeTab(h, 'tab-frank')
    await tab.connect({siteId: 'web', session: s.token, origin: REVIEW})

    // The address in another letter case is the same person.
    const res = await connect({email: 'Frank@Unseen.test'})
    expect(res).toMatchObject({status: 200, token_type: 'bearer'})
    expect(res.refresh_token).toBeUndefined()
    const called = await tool(h, res.access_token, 'describeProject', {})
    expect(called.value).toMatchObject({handledBy: 'tab-frank'})
    expect(tab.calls[0].agent).toEqual({name: 'Claude'})
    expect(await claudeOf(s.token)).toBe('connected')
    tab.close()
  })

  test('refuses everyone and everything else', async () => {
    await signIn(carol, 'other-web', OTHER)
    const email = frank.email
    const refused: Record<string, Record<string, unknown>> = {
      'never signed in to Studio': {email: 'nobody@unseen.test'},
      "another account's member": {email: carol.email},
      'no email': {},
      'an issuer that differs only in its path': {
        email,
        iss: CLAUDE_ISSUER + '2',
      },
      'another tenant': {email, aud_tenant: 'other'},
      'another audience': {email, aud: ['https://elsewhere.test']},
      'another client': {email, client_id: 'https://claude.ai/other'},
      'an old assertion': {email, iat: 1_700_000_000, exp: 1_700_000_045},
    }
    for (const [why, claims] of Object.entries(refused))
      expect({why, status: (await connect(claims)).status}).toEqual({
        why,
        status: 400,
      })
    expect((await connect({email}, true)).status).toBe(400)

    const once = h.claude.assertion({email})
    expect((await h.claude.exchange(h, once)).status).toBe(200)
    expect((await h.claude.exchange(h, once)).status).toBe(400)
  })

  test("reaches the trusting account only, not the person's others", async () => {
    const {access_token: token} = await connect({email: frank.email})
    await h.db
      .prepare(
        "INSERT INTO memberships SELECT 'other', id, 'member', created_at FROM people WHERE email = ?",
      )
      .bind(frank.email)
      .run()
    const session = await (async () => {
      const s = await signIn(frank, 'other-web', OTHER)
      const tab = new FakeTab(h, 'tab-elsewhere')
      await tab.connect({siteId: 'other-web', session: s.token, origin: OTHER})
      return tab
    })()
    const ids = async (t: string) =>
      (await tool(h, t, 'listSessions')).value.sessions.map(
        (x: any) => x.sessionId,
      )
    expect(await ids(token)).not.toContain('tab-elsewhere')
    const own = await connectorToken(h, frank)
    expect(await ids(own.token!)).toContain('tab-elsewhere')
    session.close()

    // Out of the account: the token is no good, whatever else they belong to.
    await h.db
      .prepare(
        "DELETE FROM memberships WHERE account_id = 'unseen' AND person_id = (SELECT id FROM people WHERE email = ?)",
      )
      .bind(frank.email)
      .run()
    expect((await mcp(h, token, 'tools/list')).status).toBe(403)
  })

  describe('an address that changes hands', () => {
    const later = () => new Promise((resolve) => setTimeout(resolve, 5))
    const aged = (email: string, days: number) =>
      h.db
        .prepare('UPDATE people SET email_verified_at = ? WHERE email = ?')
        .bind(new Date(Date.now() - days * 86_400_000).toISOString(), email)
        .run()
    /** Whose person id the token is for. */
    const personOf = (token: string) => token.split(':')[0]
    const idOf = async (account: GoogleAccount) =>
      (
        await h.db
          .prepare('SELECT person_id FROM identities WHERE subject = ?')
          .bind(account.sub)
          .first()
      ).person_id
    const DENIED = {
      status: 400,
      error: 'access_denied',
      error_description: expect.stringContaining('Sign in to Backstage Studio'),
    }

    test("a new holder never gets the last one's access", async () => {
      const alex = person('Alex', 'unseen.test')
      const hire = {...alex, sub: 'google-new-hire', name: 'New hire'}
      const {email} = alex
      await signIn(alex)
      const first = await connect({email, sub: 'claude-alex'})
      expect(personOf(first.access_token)).toBe(await idOf(alex))

      // Another Claude account with Alex's address, before and after a wait.
      expect(await connect({email, sub: 'claude-hire'})).toMatchObject(DENIED)
      expect(await connect({email, sub: 'claude-hire'})).toMatchObject(DENIED)
      // Alex's own keeps working meanwhile.
      expect((await connect({email, sub: 'claude-alex'})).status).toBe(200)

      // Google shows who holds it now: the new hire, as themself.
      await later()
      await signIn(hire)
      const theirs = await connect({email, sub: 'claude-hire'})
      expect(personOf(theirs.access_token)).toBe(await idOf(hire))
      expect(await idOf(hire)).not.toBe(await idOf(alex))
      // Even Alex's old Claude account no longer means Alex.
      expect(
        personOf(
          (await connect({email, sub: 'claude-alex'})).access_token ?? '',
        ),
      ).not.toBe(await idOf(alex))
    })

    test('a Claude account with a new id costs its owner one sign-in', async () => {
      const gwen = person('Gwen', 'unseen.test')
      const {email} = gwen
      await signIn(gwen)
      expect((await connect({email, sub: 'gwen-1'})).status).toBe(200)
      expect(await connect({email, sub: 'gwen-2'})).toMatchObject(DENIED)
      await later()
      await signIn(gwen)
      expect((await connect({email, sub: 'gwen-2'})).status).toBe(200)
    })

    test('an old Google sign-in is not enough for a first match', async () => {
      const hugo = person('Hugo', 'unseen.test')
      const {email} = hugo
      await signIn(hugo)
      await aged(email, 31)
      expect(await connect({email, sub: 'hugo'})).toMatchObject(DENIED)
      await later()
      await signIn(hugo)
      expect((await connect({email, sub: 'hugo'})).status).toBe(200)
      // Once matched, it stays matched.
      await aged(email, 400)
      expect((await connect({email, sub: 'hugo'})).status).toBe(200)
    })

    test('the root key can make an address prove itself again', async () => {
      const iris = person('Iris', 'unseen.test')
      const ivan = person('Ivan', 'unseen.test')
      await signIn(iris)
      await signIn(ivan)
      expect((await connect({email: iris.email, sub: 'iris'})).status).toBe(200)
      const reset = (email: string, key = ROOT, account = 'unseen') =>
        h.api(
          'DELETE',
          `/admin/accounts/${account}/claude-links/${encodeURIComponent(
            email,
          )}`,
          {key},
        )
      expect(await reset(iris.email, adminUnseen)).toMatchObject({status: 403})
      expect(await reset(iris.email, ROOT, 'other')).toMatchObject({
        status: 404,
      })
      expect(await reset('nobody@unseen.test')).toMatchObject({status: 404})
      expect(await reset(iris.email.toUpperCase())).toMatchObject({status: 200})
      // Also for someone who never auto-connected.
      expect(await reset(ivan.email)).toMatchObject({status: 200})
      await later()
      for (const [who, sub] of [
        [iris, 'iris'],
        [ivan, 'ivan'],
      ] as const) {
        const {email} = who
        expect(await connect({email, sub})).toMatchObject(DENIED)
        await later()
        await signIn(who)
        expect((await connect({email, sub})).status).toBe(200)
      }
    })
  })

  test('"connected" is about the account the site is in', async () => {
    const june = person('June', 'unseen.test')
    const here = await signIn(june)
    await h.db
      .prepare(
        "INSERT INTO memberships SELECT 'other', id, 'member', created_at FROM people WHERE email = ?",
      )
      .bind(june.email)
      .run()
    const there = await signIn(june, 'other-web', OTHER)
    const claudeThere = async () =>
      (
        await h.api('GET', '/sites/other-web', {
          key: there.token,
          origin: OTHER,
        })
      ).claude
    await connect({email: june.email, sub: 'june'})
    expect(await claudeOf(here.token)).toBe('connected')
    expect(await claudeThere()).toBeUndefined()
    // Connecting it herself reaches everything she belongs to.
    await connectorToken(h, june, 'Claude', CLAUDE_CALLBACK)
    expect(await claudeThere()).toBe('connected')
  })

  test('removing the issuer ends it', async () => {
    await signIn(frank)
    expect(
      await h.api('DELETE', `${route}/${encodeURIComponent(CLAUDE_ISSUER)}`, {
        key: ROOT,
      }),
    ).toMatchObject({status: 200})
    expect((await connect({email: frank.email})).status).toBe(400)
  })
})
