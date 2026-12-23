/*
 * @jest-environment jsdom
 */
import {readStoredKey, takeKeyFromUrl, writeStoredKey} from './accessKey'

const KEY = 'bs_site_aaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

afterEach(() => {
  history.replaceState(null, '', '/')
  localStorage.clear()
})

test('takes a key from ?backstage= and strips it, keeping other params', () => {
  history.replaceState(null, '', `/page?a=1&backstage=${KEY}#section`)
  expect(takeKeyFromUrl()).toBe(KEY)
  expect(location.pathname + location.search + location.hash).toBe(
    '/page?a=1#section',
  )
})

test('takes a key from #backstage=', () => {
  history.replaceState(null, '', `/page?backstage#backstage=${KEY}`)
  expect(takeKeyFromUrl()).toBe(KEY)
  expect(location.search).toBe('?backstage')
  expect(location.hash).toBe('')
})

test('takes a key from whichever param the site uses', () => {
  history.replaceState(null, '', `/page?review=${KEY}&backstage=1`)
  expect(takeKeyFromUrl()).toBe(KEY)
  expect(location.search).toBe('?backstage=1')
})

test('leaves ?backstage and ?backstage=1 alone', () => {
  history.replaceState(null, '', '/page?backstage=1')
  expect(takeKeyFromUrl()).toBeUndefined()
  expect(location.search).toBe('?backstage=1')
})

test('stores keys per server and site', () => {
  writeStoredKey('a#web', KEY)
  expect(readStoredKey('a#web')).toBe(KEY)
  expect(readStoredKey('b#web')).toBeUndefined()
  writeStoredKey('a#web', undefined)
  expect(readStoredKey('a#web')).toBeUndefined()
})
