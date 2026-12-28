import {prism, val} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {onProjectWritten} from '@unseenco/backstage/studio/devServer/publish'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {mergeSession, openMerge} from './mergeSession'
import {createRequestNotices} from './requestNotices'
import {readRequestMemory, remember} from './requestMemory'
import {
  answeredHere,
  bumpVersionsChanged,
  getAuthorName,
  hasAccessKey,
  remoteAccess,
  remoteVersionsConfig,
  runVersionAction,
  setAuthorName,
  setVersionStatus,
  signedInPerson,
  statusAuthor,
  versionsChanged,
} from './remoteVersions'
import type {PlacedVersion, RemoteVersionMeta} from './types'

/**
 * Asking for a version to be published, and hearing about it. The request is
 * on the version itself, and its status is the answer: merged or dismissed.
 * Every page with access asks for the site's requests when it loads and once
 * a minute, so developers see new ones and reviewers see theirs go live.
 */

export const CHECK_MS = 60_000
/** Coming back to the page often fires two events at once. */
const RETURN_GAP_MS = 2_000

/** Whether these versions can be asked for: the provider decides. */
export function canRequestPublish(): boolean {
  return !!val(remoteVersionsConfig.pointer)?.provider.requests
}

/**
 * Whether this page's build has the version: merging puts its revision in the
 * state file's history. Reactive when read inside a prism.
 */
export function isInSavedState(
  version: Pick<RemoteVersionMeta, 'projectId' | 'revision'>,
): boolean {
  const project = val(getStudio().projectsP[version.projectId as ProjectId])
  const saved = project && getSavedProjectState(project)
  return !!saved?.revisionHistory.includes(version.revision)
}

/** Whether to offer Withdraw. The server decides for real. */
export function canWithdrawRequest(version: RemoteVersionMeta): boolean {
  const p = remoteVersionsConfig.get()?.provider
  const person = p?.signIn?.person()
  return (
    !person || !!p?.accessKey?.has() || version.request?.by.id === person.id
  )
}

/** Whether this person asked for the version, or saved it. */
function isMine(version: RemoteVersionMeta): boolean {
  if (readRequestMemory().asked.includes(version.id)) return true
  const person = signedInPerson.get()
  const own = getAuthorName()
  return [version.request?.by, version.author].some((who) =>
    // Without an id, the name typed in this browser is all there is.
    who?.id ? who.id === person?.id : !!own && who?.name === own,
  )
}

export async function requestPublish(
  {projectId, id, place}: PlacedVersion,
  {note, authorName}: {note?: string; authorName?: string},
): Promise<boolean> {
  if (authorName) setAuthorName(authorName)
  const r = await runVersionAction('request a publish', place, async (p) => {
    const by = p.signIn?.person()?.name || authorName?.trim() || getAuthorName()
    return p.requests?.create(projectId, id, {
      note: note?.trim() || undefined,
      by: {name: by || 'Someone'},
    })
  })
  if (r.ok) {
    remember('asked', id)
    bumpVersionsChanged()
  }
  return r.ok
}

export async function withdrawRequest({
  projectId,
  id,
  place,
}: PlacedVersion): Promise<boolean> {
  const r = await runVersionAction('withdraw the request', place, async (p) =>
    p.requests?.withdraw(projectId, id),
  )
  if (r.ok) bumpVersionsChanged()
  return r.ok
}

// ---------------------------------------------------------------------------
// Checking

const placed = (v: RemoteVersionMeta): PlacedVersion => ({
  ...v,
  place: 'remote',
})

/**
 * Checks for requests on load, every minute while the page is visible, when
 * someone comes back to it, and after this page changes a version or its
 * access. Never opens the access key dialog. Returns a stop function.
 */
export function startPublishRequestChecks(): () => void {
  let latest: RemoteVersionMeta[] = []
  let run = 0
  let startedAt = 0
  /** Written to the state file, but not marked merged yet. */
  const toMark = new Set<string>()

  const notices = createRequestNotices({
    store: notificationsStore,
    isLoaded: (projectId) =>
      !!val(getStudio().projectsP[projectId as ProjectId]),
    isLive: isInSavedState,
    isMine,
    answeredHere,
    isMerging: (id) => {
      const s = mergeSession.get()
      return s?.type === 'ready' ? s.version.id === id : s?.versionId === id
    },
    review: (v) => openMerge(placed(v)),
    dismiss: async (v) => {
      await setVersionStatus(placed(v), 'dismissed', 'open')
    },
  })

  const announce = () => {
    const mode = remoteVersionsConfig.get()?.mode
    if (mode) notices.update(mode, latest)
  }

  async function check(): Promise<void> {
    const current = ++run
    startedAt = Date.now()
    const p = remoteVersionsConfig.get()?.provider
    if (!p?.requests) return
    if (hasAccessKey()) {
      let items: RemoteVersionMeta[]
      try {
        items = await p.requests.list()
      } catch {
        return // Offline, or the key was revoked: the next check may do better.
      }
      if (current !== run) return
      latest = items
    } else {
      latest = []
    }
    await markWritten()
    announce()
  }

  /** Marks the versions whose changes reached the state file as merged. */
  async function markWritten(except?: string) {
    for (const id of toMark) {
      if (id === except) continue
      const version = latest.find((v) => v.id === id)
      if (version?.status !== 'open') {
        toMark.delete(id) // The merge dialog marked it, or someone answered.
        continue
      }
      try {
        const merged = await remoteVersionsConfig
          .get()
          ?.provider.update(version.projectId, id, {
            status: 'merged',
            fromStatus: 'open',
            by: statusAuthor(),
          })
        if (!merged) continue
        toMark.delete(id)
        latest = latest.map((v) => (v.id === id ? merged : v))
        answeredHere.add(id)
        bumpVersionsChanged()
        notificationsStore.add(
          {
            type: 'success',
            title: `Marked “${version.label}” as merged`,
            message: 'The state file you just published has its changes.',
            docs: [],
            actions: [
              {
                label: 'Reopen',
                run: async () => {
                  await setVersionStatus(placed(version), 'open', 'merged')
                },
              },
            ],
          },
          true,
        )
      } catch {
        // Tried again on the next check.
      }
    }
  }

  /**
   * Publishing after "Edit from this version" answers a request too. Only
   * when the version is new to the file: a reopened one stays open.
   */
  async function noteWritten(
    projectId: string,
    written: OnDiskState,
    previous: OnDiskState | undefined,
  ) {
    if (remoteVersionsConfig.get()?.mode !== 'dev') return
    // The merge dialog marks its own version. If that fails, the next check
    // does it.
    const s = mergeSession.get()
    const merging = s?.type === 'ready' ? s.version.id : undefined
    await check()
    for (const v of latest) {
      if (
        v.projectId === projectId &&
        v.status === 'open' &&
        written.revisionHistory.includes(v.revision) &&
        !previous?.revisionHistory.includes(v.revision)
      )
        toMark.add(v.id)
    }
    await markWritten(merging)
    announce()
  }

  const onReturn = () => {
    if (document.visibilityState === 'hidden') return
    if (Date.now() - startedAt < RETURN_GAP_MS) return
    void check()
  }
  const timer = setInterval(() => {
    if (document.visibilityState !== 'hidden') void check()
  }, CHECK_MS)
  document.addEventListener('visibilitychange', onReturn)
  window.addEventListener('focus', onReturn)
  const stopWritten = onProjectWritten((...args) => void noteWritten(...args))

  const {ticker} = getStudio()
  const access = prism(() => ({
    config: val(remoteVersionsConfig.pointer),
    person: val(signedInPerson.pointer),
    access: val(remoteAccess.pointer),
    changed: val(versionsChanged.pointer),
  }))
  // Runs once now: that's the check on load.
  const stopAccess = access.onChange(ticker, () => void check(), true)

  // Projects may load after the first check.
  const saved = prism(() =>
    Object.values(val(getStudio().projectsP))
      .map((p) => p && getSavedProjectState(p)?.revisionHistory[0])
      .join('\n'),
  )
  const stopSaved = saved.onChange(ticker, announce)

  return () => {
    run++
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onReturn)
    window.removeEventListener('focus', onReturn)
    stopWritten()
    stopAccess()
    stopSaved()
    notices.clear()
  }
}
