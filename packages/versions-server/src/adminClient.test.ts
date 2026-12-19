import {AdminApiError, adminClient} from './adminClient'
import {createVersionsHandler} from './handler'
import {memoryStorage} from './storage/memory'

const ROOT = 'root-key-for-tests'

function setup() {
  const handler = createVersionsHandler({
    storage: memoryStorage(),
    rootKey: ROOT,
    keySecret: 'key-secret-for-tests',
  })
  const fetch = (input: string, init?: RequestInit) =>
    handler(new Request(input, init))
  const client = (key: string) =>
    adminClient({server: 'https://versions.test/v1/', key, fetch})
  return {client}
}

test('admin client: account, sites and keys over HTTP', async () => {
  const {client} = setup()
  const {account, adminKey} = await client(ROOT).createAccount('acme', 'Acme')
  expect(account.id).toBe('acme')
  expect(adminKey.key).toMatch(/^bs_admin_/)

  const admin = client(adminKey.key)
  const {site, defaultKey} = await admin.createSite('web', {
    name: 'Website',
    allowedOrigins: ['https://review.example'],
  })
  expect(site).toMatchObject({id: 'web', accountId: 'acme', name: 'Website'})
  expect(defaultKey).toMatchObject({name: 'Everyone', isDefault: true})
  expect((await admin.defaultKey('web')).key).toBe(defaultKey!.key)
  const rotated = await admin.rotateDefaultKey('web')
  expect(rotated.key).not.toBe(defaultKey!.key)
  expect((await admin.defaultKey('web')).key).toBe(rotated.key)
  expect((await admin.listSites()).map((s) => s.id)).toEqual(['web'])
  expect(
    await admin.updateSite('web', {name: 'Site', allowedOrigins: []}),
  ).toMatchObject({name: 'Site', allowedOrigins: []})

  const key = await admin.createKey('web', 'Reviewers')
  expect(key.key).toMatch(/^bs_site_/)
  const listed = await admin.listKeys('web')
  expect(listed.map((k) => [k.name, !!k.isDefault, !!k.revokedAt])).toEqual([
    ['Everyone', true, true],
    ['Everyone', true, false],
    ['Reviewers', false, false],
  ])
  for (const k of listed) {
    expect(k).not.toHaveProperty('hash')
    expect(k).not.toHaveProperty('encryptedKey')
  }
  expect((await admin.revokeKey('web', listed[2].id)).revokedAt).toBeDefined()
})

test('admin client: API errors carry the code and message', async () => {
  const {client} = setup()
  const err = await client('bs_admin_nope')
    .listSites()
    .catch((e) => e)
  expect(err).toBeInstanceOf(AdminApiError)
  expect(err).toMatchObject({status: 401, code: 'unauthorized'})
  await expect(client(ROOT).listSites()).rejects.toMatchObject({
    status: 403,
    code: 'forbidden',
  })
})
