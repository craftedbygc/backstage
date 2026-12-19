import {generateKey, keyKind, safeEqual, sha256Hex, ulid} from './crypto'

test('ulids sort in creation order, even within one millisecond', () => {
  const t = Date.parse('2026-12-19T10:00:00.000Z')
  const ids = [ulid(t), ulid(t), ulid(t), ulid(t + 1), ulid(t - 5)]
  expect(ids.every((id) => /^[0-9A-Z]{26}$/.test(id))).toBe(true)
  expect([...ids].sort()).toEqual(ids)
})

test('keys have the documented shapes and kinds', () => {
  const site = generateKey('site')
  const admin = generateKey('admin')
  expect(site.key).toBe(`bs_site_${site.id}_${site.key.slice(-32)}`)
  expect(keyKind(site.key)).toBe('site')
  expect(keyKind(admin.key)).toBe('admin')
  expect(keyKind('bs_site_short')).toBeUndefined()
  expect(generateKey('site').key).not.toBe(site.key)
})

test('sha256Hex and safeEqual', async () => {
  expect(await sha256Hex('abc')).toBe(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  expect(safeEqual('abc', 'abc')).toBe(true)
  expect(safeEqual('abc', 'abd')).toBe(false)
  expect(safeEqual('abc', 'ab')).toBe(false)
})
