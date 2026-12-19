/*
 * @jest-environment jsdom
 */
import {readStoredKey, takeKeyFromUrl, writeStoredKey} from './accessKey'

const KEY = 'bs_site_aaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

afterEach(() => {
  history.replaceState(null, '', '/')
  localStorage.clear()
})

test('takes a key from ?gui= and strips it, keeping other params', () => {
  history.replaceState(null, '', `/page?a=1&gui=${KEY}#section`)
  expect(takeKeyFromUrl()).toBe(KEY)
  expect(location.pathname + location.search + location.hash).toBe(
    '/page?a=1#section',
  )
})

test('takes a key from #gui=', () => {
  history.replaceState(null, '', `/page?gui#gui=${KEY}`)
  expect(takeKeyFromUrl()).toBe(KEY)
  expect(location.search).toBe('?gui')
  expect(location.hash).toBe('')
})

test('leaves ?gui and ?gui=1 alone', () => {
  history.replaceState(null, '', '/page?gui=1')
  expect(takeKeyFromUrl()).toBeUndefined()
  expect(location.search).toBe('?gui=1')
})

test('stores keys per server and site', () => {
  writeStoredKey('a#web', KEY)
  expect(readStoredKey('a#web')).toBe(KEY)
  expect(readStoredKey('b#web')).toBeUndefined()
  writeStoredKey('a#web', undefined)
  expect(readStoredKey('a#web')).toBeUndefined()
})
