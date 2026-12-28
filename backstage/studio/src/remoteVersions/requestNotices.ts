import type {createNotificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {forget, readRequestMemory, remember} from './requestMemory'
import type {RemoteVersionMeta} from './types'

type RequestNoticesOptions = {
  store: Pick<ReturnType<typeof createNotificationsStore>, 'add' | 'dismiss'>
  /** Whether this page has the project: without it there's nothing to merge. */
  isLoaded: (projectId: string) => boolean
  /** Whether this page's build has the version. */
  isLive: (version: RemoteVersionMeta) => boolean
  /** Whether this person asked for the version, or saved it. */
  isMine: (version: RemoteVersionMeta) => boolean
  /** Versions this page answered itself. */
  answeredHere: ReadonlySet<string>
  /** Whether the version is in the merge dialog. */
  isMerging: (versionId: string) => boolean
  review: (version: RemoteVersionMeta) => void | Promise<void>
  dismiss: (version: RemoteVersionMeta) => void | Promise<void>
}

const NOTE_LENGTH = 240

const shorten = (text: string) =>
  text.length > NOTE_LENGTH ? `${text.slice(0, NOTE_LENGTH).trim()}…` : text

/** Asking again for the same version is a new request. */
const requestKey = (v: RemoteVersionMeta) => `${v.id}@${v.request?.at}`

/**
 * The notifications publish requests cause. Names, labels and notes come from
 * a remote site, so every message here is plain text, never Markdown.
 */
export function createRequestNotices(options: RequestNoticesOptions) {
  const {store, isLoaded, isLive, isMine, isMerging, answeredHere} = options
  /** Request key → the notification asking a developer to answer it. */
  const shown = new Map<string, {notification: string; versionId: string}>()

  function hide(key: string) {
    const entry = shown.get(key)
    // First, so its onDismiss doesn't count as someone closing it.
    shown.delete(key)
    if (entry) store.dismiss(entry.notification)
  }

  function ask(version: RemoteVersionMeta) {
    const key = requestKey(version)
    const {seen, closed} = readRequestMemory()
    if (shown.has(key) || closed.includes(key)) return
    const {by, note} = version.request!
    /** Until it's really answered, the notification comes back quietly. */
    const answer = (fn: () => void | Promise<void>) => () => {
      forget('closed', key)
      return fn()
    }
    const notification = store.add(
      {
        type: 'info',
        title: `${by.name} asks to publish “${version.label}”`,
        message: note ? `“${shorten(note)}”` : `In ${version.projectId}.`,
        plainText: true,
        docs: [],
        // One toast per browser; after a reload it waits behind the bell.
        quiet: seen.includes(key),
        actions: [
          {
            label: 'Review',
            primary: true,
            run: answer(() => options.review(version)),
          },
          {
            label: 'Dismiss request',
            run: answer(() => options.dismiss(version)),
          },
        ],
        onDismiss: () => {
          if (shown.delete(key)) remember('closed', key)
        },
      },
      true,
    )
    shown.set(key, {notification, versionId: version.id})
    remember('seen', key)
  }

  /** A developer's page: what is waiting, and what someone else answered. */
  function updateDev(items: RemoteVersionMeta[]) {
    const waiting = items.filter(
      (v) => v.request && v.status === 'open' && isLoaded(v.projectId),
    )
    const keys = new Set(waiting.map(requestKey))
    for (const [key, {versionId}] of [...shown]) {
      if (keys.has(key)) continue
      hide(key)
      const version = items.find((v) => v.id === versionId)
      if (!version?.resolution || answeredHere.has(versionId)) continue
      store.add(
        {
          type: 'info',
          title: `${version.resolution.by.name} ${version.status} “${version.label}”`,
          message: `${version.request?.by.name ?? 'Someone'} had asked to publish it.`,
          plainText: true,
          docs: [],
          quiet: true,
        },
        true,
      )
    }
    // Oldest first, so the newest ends up on top.
    for (const version of [...waiting].reverse()) {
      if (!isMerging(version.id)) ask(version)
    }
  }

  /** A remote page: a version of theirs that this build now has. */
  function updateRemote(items: RemoteVersionMeta[]) {
    for (const version of items) {
      if (version.status !== 'merged') continue
      if (readRequestMemory().live.includes(version.id)) continue
      if (!isMine(version) || !isLive(version)) continue
      remember('live', version.id)
      store.add(
        {
          type: 'success',
          title: `“${version.label}” is live`,
          message: 'Its changes are on this site now.',
          docs: [],
        },
        true,
      )
    }
  }

  return {
    update(mode: 'dev' | 'remote', items: RemoteVersionMeta[]) {
      if (mode === 'dev') updateDev(items)
      else updateRemote(items)
    },
    clear() {
      for (const key of [...shown.keys()]) hide(key)
    },
  }
}
