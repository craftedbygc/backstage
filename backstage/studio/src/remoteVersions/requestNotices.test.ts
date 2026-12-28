/*
 * @jest-environment jsdom
 */
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {createNotificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {NotificationMessage} from '@unseenco/backstage/studio/notify'
import {createRequestNotices} from './requestNotices'
import type {RemoteVersionMeta} from './types'

const HTML = '<img src=x onerror=alert(1)>**bold**'

const version = (
  patch: Partial<RemoteVersionMeta> = {},
): RemoteVersionMeta => ({
  id: 'v1',
  site: 'web',
  projectId: HTML,
  label: HTML,
  author: {name: HTML},
  createdAt: 't',
  updatedAt: 't',
  source: {env: 'remote'},
  revision: 'r1',
  definitionVersion: '1',
  summary: {changed: 1, sheets: []},
  status: 'open',
  request: {at: 't1', by: {name: HTML}},
  ...patch,
})

function setup() {
  const store = createNotificationsStore()
  const notices = createRequestNotices({
    store,
    isLoaded: () => true,
    isLive: () => true,
    isMine: () => true,
    isMerging: () => false,
    answeredHere: new Set(),
    review() {},
    dismiss() {},
  })
  return {store, notices}
}

beforeEach(() => localStorage.clear())

test('names, labels and notes from a remote site never become HTML', () => {
  const {store, notices} = setup()
  const resolution = {at: 't2', by: {name: HTML}}
  const note = {at: 't1', by: {name: HTML}, note: HTML}
  notices.update('dev', [version(), version({id: 'v2', request: note})])
  notices.update('dev', [
    version({status: 'dismissed', resolution}),
    version({id: 'v2', request: note}),
  ])
  notices.update('remote', [version({status: 'merged', resolution})])

  const all = store.getSnapshot()
  expect(all).toHaveLength(3)
  for (const {message, plainText} of all) {
    const node = document.createElement('div')
    const root = createRoot(node)
    flushSync(() =>
      root.render(
        React.createElement(NotificationMessage, {message, plainText}),
      ),
    )
    expect(node.textContent).toContain(message)
    expect(node.querySelector('img, strong')).toBeNull()
    root.unmount()
  }
})

test('asking again after a dismissal is a new notification', () => {
  const {store, notices} = setup()
  notices.update('dev', [version()])
  store.dismiss(store.getSnapshot()[0].id)
  notices.update('dev', [version()])
  expect(store.getSnapshot()).toHaveLength(0)
  notices.update('dev', [version({request: {at: 't9', by: {name: 'C'}}})])
  expect(store.getSnapshot()).toMatchObject([{quiet: false}])
})
