/*
 * @jest-environment jsdom
 */
import {
  formatPreviewWindowName,
  formatRemoteEditorHash,
} from '@unseenco/backstage-shared/remoteEditorWindow'
import {isStudioRequested} from './studio-requested'

const KEY = 'bs_site_aaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const goTo = (url: string) => history.replaceState(null, '', url)

afterEach(() => {
  goTo('/')
  window.name = ''
  sessionStorage.clear()
  jest.restoreAllMocks()
})

test('is off until the URL asks', () => {
  expect(isStudioRequested()).toBe(false)
  goTo('/?other=1#section')
  expect(isStudioRequested()).toBe(false)
})

test.each([
  '/?backstage',
  '/?backstage=1',
  '/?a=1&backstage=yes#section',
  '/#backstage=1',
  `/#backstage=${KEY}`,
])('%s turns it on, also after the param is gone', (url) => {
  goTo(url)
  expect(isStudioRequested()).toBe(true)
  goTo('/another-page')
  expect(isStudioRequested()).toBe(true)
})

test.each(['0', 'false', 'off', 'OFF'])('=%s turns it off again', (value) => {
  goTo('/?backstage')
  isStudioRequested()
  goTo(`/?backstage=${value}`)
  expect(isStudioRequested()).toBe(false)
  goTo('/')
  expect(isStudioRequested()).toBe(false)
})

test('a #backstage anchor is not a request', () => {
  goTo('/#backstage')
  expect(isStudioRequested()).toBe(false)
})

test('uses the given param, and only that one', () => {
  goTo('/?backstage')
  expect(isStudioRequested({param: 'review'})).toBe(false)
  goTo('/?review')
  expect(isStudioRequested()).toBe(false)
  expect(isStudioRequested({param: 'review'})).toBe(true)
})

test('never stores an access key', () => {
  goTo(`/?backstage=${KEY}`)
  isStudioRequested()
  expect(JSON.stringify({...sessionStorage, ...localStorage})).not.toContain(
    'bs_site_',
  )
})

test('is on in the windows Studio opens', () => {
  goTo(`/${formatRemoteEditorHash('tab-1')}`)
  expect(isStudioRequested()).toBe(true)
  goTo('/')
  window.name = formatPreviewWindowName('tab-1')
  expect(isStudioRequested()).toBe(true)
})

test('works while the param is there when storage is blocked', () => {
  const blocked = () => {
    throw new Error('blocked')
  }
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  goTo('/?backstage')
  expect(isStudioRequested()).toBe(true)
  goTo('/')
  expect(isStudioRequested()).toBe(false)
})
