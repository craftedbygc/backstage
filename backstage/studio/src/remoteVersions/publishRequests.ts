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
  changingStatus,
  dropRefusedAccess,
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
import {RemoteVersionsError} from './types'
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
  /** `versionsChanged` when `latest` was asked for: a change makes it old. */
  let latestAsOf = 0
  let run = 0
  let startedAt = 0
  /** Revisions Studio wrote to a state file, not yet compared with the list. */
  let written: Array<{projectId: string; revision: string}> = []
  /** Versions in the state file, but not marked merged yet. */
  const toMark = new Set<string>()

  const isMerging = (id: string) => {
    const s = mergeSession.get()
    return s?.type === 'ready' ? s.version.id === id : s?.versionId === id
  }

  const notices = createRequestNotices({
    store: notificationsStore,
    isLoaded: (projectId) =>
      !!val(getStudio().projectsP[projectId as ProjectId]),
    isLive: isInSavedState,
    isMine,
    answeredHere,
    isMerging,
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
    if (!hasAccessKey()) {
      latest = []
      announce()
      return
    }
    const asOf = versionsChanged.get()
    const session = p.signIn?.session()
    // The list only answers for what was written before asking for it.
    const compared = written
    let items: RemoteVersionMeta[]
    try {
      items = await p.requests.list()
    } catch (e) {
      if (
        current === run &&
        e instanceof RemoteVersionsError &&
        e.code === 'unauthorized' &&
        // Not signed in again meanwhile.
        p.signIn?.session() === session &&
        (session || p.accessKey?.has())
      )
        // Losing access causes a new check, with the key if there is one.
        dropRefusedAccess(
          p,
          p.accessKey?.has()
            ? 'Studio uses your access key until you sign in again.'
            : 'Sign in again to go on.',
        )
      return // Otherwise offline: the next check may do better.
    }
    // This page changed a version meanwhile: that causes another check.
    if (current !== run || asOf !== versionsChanged.get()) return
    latest = items
    latestAsOf = asOf
    written = written.filter((w) => !compared.includes(w))
    for (const v of items) {
      if (
        compared.some(
          (w) => w.projectId === v.projectId && w.revision === v.revision,
        )
      )
        toMark.add(v.id)
    }
    await markWritten()
    announce()
  }

  /** Marks the versions whose changes reached the state file as merged. */
  async function markWritten() {
    for (const id of toMark) {
      if (latestAsOf !== versionsChanged.get()) return
      // The merge dialog marks its own version. If that fails, a later check
      // does it. Another check may also be marking it already.
      if (isMerging(id) || changingStatus.has(id)) continue
      const version = latest.find((v) => v.id === id)
      if (version?.status !== 'open') {
        toMark.delete(id) // Someone answered, or it was withdrawn.
        continue
      }
      changingStatus.add(id)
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
      } finally {
        changingStatus.delete(id)
      }
    }
  }

  /**
   * Publishing after "Edit from this version" answers a request too. Only
   * when the version is new to the file: a reopened one stays open.
   */
  function noteWritten(
    projectId: string,
    state: OnDiskState,
    previous: OnDiskState | undefined,
  ) {
    const config = remoteVersionsConfig.get()
    if (config?.mode !== 'dev' || !config.provider.requests) return
    const added = state.revisionHistory
      .filter((revision) => !previous?.revisionHistory.includes(revision))
      .map((revision) => ({projectId, revision}))
    // Kept until a check gets the list: this one may fail, or be overtaken.
    written = [...written, ...added]
    void check()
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
  const stopWritten = onProjectWritten(noteWritten)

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
