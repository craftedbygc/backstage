/*
 * @jest-environment jsdom
 */
import {httpVersionsProvider} from './httpVersionsProvider'
import {canChangeVersion, setRemoteVersionsOption} from './remoteVersions'
import type {PlacedVersion} from './types'

const reply = (body: unknown) =>
  ({ok: true, status: 200, json: async () => body}) as unknown as Response

const provider = (info: Record<string, unknown>) =>
  httpVersionsProvider({
    endpoint: 'https://s.test/v1',
    site: 's',
    devKey: 'bs_site_abc',
    fetch: (async () =>
      reply({ok: true, site: {id: 's', name: 'S'}, ...info})) as typeof fetch,
  })

describe('checkAccess', () => {
  test('says whether agents are on for the site', async () => {
    const on = await provider({
      key: {id: 'k', name: 'n', kind: 'user'},
      mcpEnabled: true,
    }).checkAccess()
    expect(on.agents).toBe(true)
    const off = await provider({
      key: {id: 'k', name: 'n', kind: 'user'},
    }).checkAccess()
    expect(off.agents).toBe(false)
  })

  test('a session answer without a key still works', async () => {
    const res = await provider({mcpEnabled: true}).checkAccess()
    expect(res).toEqual({site: {id: 's', name: 'S'}, agents: true})
  })

  test('passes on how far connecting Claude is, if it knows the value', async () => {
    const claude = async (value: unknown) =>
      (await provider({mcpEnabled: true, claude: value}).checkAccess()).claude
    expect(await claude('connected')).toBe('connected')
    expect(await claude('automatic')).toBe('automatic')
    expect(await claude('something-newer')).toBeUndefined()
  })
})

describe('changing versions while signed in', () => {
  const endpoint = 'https://s.test/v1'
  const site = 's'
  const person = {id: 'p_ada', name: 'Ada', email: 'ada@x.test'}
  const session = 'bs_user_abcdefghij_abcdefghijklmnopqrstuvwxyzabcdef'

  const refuse = (status: number, error: string) =>
    ({
      ok: false,
      status,
      json: async () => ({ok: false, error, message: error}),
    }) as unknown as Response

  /** Signed in as Ada; the server refuses her session with a 403. */
  function setup(devKey: string | undefined, forKey: () => Response) {
    localStorage.setItem(
      `backstage.remoteVersions.session:${endpoint}#${site}`,
      JSON.stringify({
        session,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        person,
      }),
    )
    const sent: string[] = []
    const p = httpVersionsProvider({
      endpoint,
      site,
      devKey,
      fetch: (async (_url: string, init: RequestInit) => {
        const auth = (init.headers as Record<string, string>).authorization
        sent.push(auth.replace('Bearer ', ''))
        return auth.includes(session) ? refuse(403, 'forbidden') : forKey()
      }) as typeof fetch,
    })
    setRemoteVersionsOption({mode: 'remote', provider: p})
    return {p, sent}
  }

  const by = (id?: string) =>
    ({author: {name: 'Ada', id}, place: 'remote'}) as unknown as PlacedVersion

  afterEach(() => {
    setRemoteVersionsOption(undefined)
    localStorage.clear()
  })

  test('without a key: only your own, and a refusal is passed on', async () => {
    const {p, sent} = setup(undefined, () => reply({ok: true}))
    expect(canChangeVersion(by(person.id))).toBe(true)
    expect(canChangeVersion(by('p_bob'))).toBe(false)
    expect(canChangeVersion(by())).toBe(false)
    await expect(p.remove('P', 'v')).rejects.toMatchObject({code: 'forbidden'})
    expect(sent).toEqual([session])
  })

  test('with a key too: the key is used when the session is refused', async () => {
    const {p, sent} = setup('bs_site_abc', () => reply({ok: true}))
    expect(canChangeVersion(by('p_bob'))).toBe(true)
    await p.remove('P', 'v')
    expect(sent).toEqual([session, 'bs_site_abc'])
  })

  test('a revoked key is forgotten, without ending the session', async () => {
    const {p} = setup('bs_site_abc', () => refuse(401, 'unauthorized'))
    await expect(p.remove('P', 'v')).rejects.toMatchObject({code: 'forbidden'})
    expect(p.signIn?.session()).toBe(session)
    expect(canChangeVersion(by('p_bob'))).toBe(false)
  })
})
