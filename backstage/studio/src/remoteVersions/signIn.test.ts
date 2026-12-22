/*
 * @jest-environment jsdom
 */
import {STUDIO_SIGN_IN_MESSAGE} from '@unseenco/backstage-shared/studioAuthProtocol'
import {createStudioSignIn} from './signIn'
import type {SignInEnv, SignInPopup} from './signIn'

const ENDPOINT = 'https://server.example/v1'
const SERVER = 'https://server.example'

/** jsdom has no `Response`. */
const reply = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  }) as unknown as Response

const person = {id: 'p1', name: 'Ada', email: 'ada@example.com'}

/** A fake server and a fake popup. */
function setup(
  over: {exchange?: (body: unknown, init: RequestInit) => Response} = {},
) {
  const sent: Array<(m: {origin: string; data: unknown}) => void> = []
  const popup = {
    closed: false,
    url: undefined as string | undefined,
    navigate(url: string) {
      this.url = url
    },
    focus() {},
    close() {
      this.closed = true
    },
  }
  let blocked = false
  const env: SignInEnv = {
    origin: 'https://site.example',
    open: () => (blocked ? null : (popup as unknown as SignInPopup)),
    listen(handler) {
      sent.push(handler)
      return () => sent.splice(sent.indexOf(handler), 1)
    },
    randomBytes: (n) => new Uint8Array(n).map((_, i) => i + 1),
    sha256: async () => new Uint8Array([9, 9, 9]),
  }
  const requests: Array<{url: string; init: RequestInit}> = []
  const fetchFake = (async (url: string, init: RequestInit) => {
    requests.push({url, init})
    if (init.method === 'DELETE') return reply({ok: true})
    return (
      over.exchange?.(JSON.parse(init.body as string), init) ??
      reply({
        ok: true,
        session: 'bs_user_abc_secret',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        person,
      })
    )
  }) as unknown as typeof fetch
  let now = Date.now()
  const signIn = createStudioSignIn({
    endpoint: ENDPOINT,
    site: 'my site',
    storageId: `${ENDPOINT}#my site`,
    fetch: fetchFake,
    env,
    now: () => now,
    closedGraceMs: 0,
  })
  const state = () => new URL(popup.url!).searchParams.get('state')!
  const deliver = (origin: string, data: unknown) =>
    sent.forEach((h) => h({origin, data}))
  return {
    signIn,
    popup,
    requests,
    state,
    deliver,
    block: () => (blocked = true),
    advance: (ms: number) => (now += ms),
  }
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

beforeEach(() => localStorage.clear())

describe('sign-in', () => {
  test('opens the popup with state and a PKCE challenge, then exchanges the code', async () => {
    const t = setup()
    const result = t.signIn.start()
    await flush()
    const url = new URL(t.popup.url!)
    expect(url.origin + url.pathname).toBe(
      `${SERVER}/v1/sites/my%20site/sign-in`,
    )
    expect(url.searchParams.get('origin')).toBe('https://site.example')
    expect(url.searchParams.get('code_challenge')).toBeTruthy()
    // The verifier itself never goes in the URL.
    expect(url.search).not.toContain(
      'AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHx8',
    )

    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'the-code',
    })
    expect(await result).toEqual({ok: true, person})

    const exchange = t.requests[0]
    expect(exchange.url).toBe(`${ENDPOINT}/sites/my%20site/session`)
    expect(JSON.parse(exchange.init.body as string)).toMatchObject({
      code: 'the-code',
    })
    expect(t.signIn.session()).toBe('bs_user_abc_secret')
    expect(t.signIn.person()).toEqual(person)
    expect(t.popup.closed).toBe(true)
  })

  test('keeps the session per server and site', async () => {
    const t = setup()
    const p = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    await p
    const again = createStudioSignIn({
      endpoint: ENDPOINT,
      site: 'my site',
      storageId: `${ENDPOINT}#my site`,
    })
    expect(again.session()).toBe('bs_user_abc_secret')
    const other = createStudioSignIn({
      endpoint: ENDPOINT,
      site: 'other',
      storageId: `${ENDPOINT}#other`,
    })
    expect(other.session()).toBeUndefined()
  })

  test('ignores a message from the wrong origin', async () => {
    const t = setup()
    const result = t.signIn.start()
    await flush()
    t.deliver('https://evil.example', {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'stolen',
    })
    await flush()
    expect(t.requests).toHaveLength(0)
    expect(t.signIn.session()).toBeUndefined()
    // Still waiting: the right message still works.
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'real',
    })
    expect((await result).ok).toBe(true)
  })

  test('ignores a message with the wrong state, or not for sign-in', async () => {
    const t = setup()
    const result = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: 'not-it',
      ok: true,
      code: 'x',
    })
    t.deliver(SERVER, {type: 'other', state: t.state(), ok: true, code: 'x'})
    t.deliver(SERVER, 'just a string')
    t.deliver(SERVER, null)
    await flush()
    expect(t.requests).toHaveLength(0)
    t.signIn.cancel()
    expect(await result).toMatchObject({ok: false, error: 'cancelled'})
  })

  test('a blocked popup', async () => {
    const t = setup()
    t.block()
    expect(await t.signIn.start()).toMatchObject({ok: false, error: 'blocked'})
  })

  test('a closed popup is cancelled', async () => {
    jest.useFakeTimers()
    try {
      const t = setup()
      const result = t.signIn.start()
      await flush()
      t.popup.closed = true
      jest.advanceTimersByTime(600)
      jest.advanceTimersByTime(600)
      await flush()
      expect(await result).toMatchObject({ok: false, error: 'cancelled'})
    } finally {
      jest.useRealTimers()
    }
  })

  test('the popup saying cancelled or no-access', async () => {
    for (const error of ['cancelled', 'no-access'] as const) {
      const t = setup()
      const result = t.signIn.start()
      await flush()
      t.deliver(SERVER, {
        type: STUDIO_SIGN_IN_MESSAGE,
        state: t.state(),
        ok: false,
        error,
      })
      expect(await result).toMatchObject({ok: false, error})
    }
  })

  test('a server that refuses the exchange', async () => {
    const t = setup({
      exchange: () => reply({ok: false}, 403),
    })
    const result = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    expect(await result).toMatchObject({ok: false, error: 'no-access'})
    expect(t.signIn.session()).toBeUndefined()
  })

  test('a malformed exchange answer is a failure', async () => {
    const t = setup({
      exchange: () => reply({ok: true, session: 'nope'}),
    })
    const result = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    expect(await result).toMatchObject({ok: false, error: 'failed'})
  })

  test('an expired session is dropped', async () => {
    const t = setup()
    const p = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    await p
    const changes = jest.fn()
    t.signIn.onChange(changes)
    t.advance(2 * 86_400_000)
    expect(t.signIn.session()).toBeUndefined()
    expect(changes).toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

  test('sign out forgets the session and tells the server', async () => {
    const t = setup()
    const p = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    await p
    await t.signIn.signOut()
    expect(t.signIn.person()).toBeUndefined()
    const del = t.requests.find((r) => r.init.method === 'DELETE')!
    expect(del.url).toBe(`${ENDPOINT}/sites/my%20site/session`)
    expect(del.init.headers).toEqual({
      authorization: 'Bearer bs_user_abc_secret',
    })
  })

  test('the session is never written to the popup URL', async () => {
    const t = setup()
    const p = t.signIn.start()
    await flush()
    t.deliver(SERVER, {
      type: STUDIO_SIGN_IN_MESSAGE,
      state: t.state(),
      ok: true,
      code: 'c',
    })
    await p
    expect(t.popup.url).not.toContain('bs_user_')
  })
})
