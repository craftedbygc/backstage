/*
 * @jest-environment jsdom
 */
import {httpVersionsProvider} from './httpVersionsProvider'

const reply = (body: unknown) =>
  ({ok: true, status: 200, json: async () => body} as unknown as Response)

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
