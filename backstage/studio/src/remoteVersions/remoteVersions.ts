import {stringifyProjectState} from '@unseenco/backstage-shared/utils/stringifyProjectState'
import {Atom, val} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {downloadFile} from '@unseenco/backstage/studio/utils/downloadFile'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  devServerStatus,
  localVersionsUrl,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {warnNotConfigured} from '@unseenco/backstage/studio/devServer/notConfigured'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import type {StudioPerson} from '@unseenco/backstage-shared/studioAuthProtocol'
import {takeKeyFromUrl} from './accessKey'
import {summarizeChangedProps} from './summarizeChanges'
import {listChangedProps} from './changedProps'
import {versionedProjects} from './versionedProjects'
import {localVersionsProvider} from './localVersionsProvider'
import type {ChangedProp} from './changedProps'
import type {
  PlacedVersion,
  RemoteVersion,
  RemoteVersionMeta,
  RemoteVersionsAccess,
  RemoteVersionsOption,
  RemoteVersionsProvider,
  VersionPlace,
  VersionRef,
  VersionStatus,
} from './types'
import {RemoteVersionsError} from './types'

/** `studio.initialize({remoteVersions})`; `undefined` hides the remote UI. */
export const remoteVersionsConfig = new Atom<RemoteVersionsOption | undefined>(
  undefined,
)

/** Who is signed in to the versions server, if anyone. */
export const signedInPerson = new Atom<StudioPerson | undefined>(undefined)

let stopWatchingSignIn: (() => void) | undefined

export function setRemoteVersionsOption(
  value: RemoteVersionsOption | undefined,
) {
  stopWatchingSignIn?.()
  stopWatchingSignIn = undefined
  remoteVersionsConfig.set(value)
  remoteAccess.set({state: 'unknown'})
  const signIn = value?.provider.signIn
  signedInPerson.set(signIn?.person())
  if (signIn) {
    stopWatchingSignIn = signIn.onChange(() =>
      signedInPerson.set(signIn.person()),
    )
  }
  if (!value) return
  const fromUrl = takeKeyFromUrl()
  if (fromUrl && value.provider.accessKey) value.provider.accessKey.set(fromUrl)
}

function provider(): RemoteVersionsProvider {
  const config = remoteVersionsConfig.get()
  if (!config) throw new Error('Remote versions are not configured.')
  return config.provider
}

/**
 * Where this page can keep versions, this computer first. Reactive: read it
 * inside a prism. A deployed site only has its versions server, even when a
 * dev server is around.
 */
export function versionPlaces(): VersionPlace[] {
  const config = val(remoteVersionsConfig.pointer)
  const places: VersionPlace[] = []
  if (
    val(localVersionsUrl.pointer) &&
    config?.mode !== 'remote' &&
    !config?.provider.inBrowser
  ) {
    places.push('computer')
  }
  if (config) places.push('remote')
  return places
}

/** The provider for a place. Throws when remote versions aren't configured. */
export function versionsProviderFor(
  place: VersionPlace,
): RemoteVersionsProvider {
  return place === 'computer' ? localVersionsProvider : provider()
}

type RemoteAccess =
  {state: 'unknown'} | {state: 'ok'; access: RemoteVersionsAccess}

/** What the last successful access check said; the panel footer shows it. */
export const remoteAccess = new Atom<RemoteAccess>({state: 'unknown'})

// ---------------------------------------------------------------------------
// Enter access key dialog

type AccessKeyReason = 'save' | 'view'

type AccessKeyRequest = {
  reason: AccessKeyReason
  /** The provider offers sign-in: the dialog leads with it. */
  canSignIn: boolean
  /** Set after a rejected key or a failed sign-in. */
  error?: string
  checking?: boolean
  /** The sign-in window is open. */
  signingIn?: boolean
}

/** Drives the Enter access key dialog; `undefined` when it's closed. */
export const accessKeyRequest = new Atom<AccessKeyRequest | undefined>(
  undefined,
)

let settleAccessKeyRequest: ((ok: boolean) => void) | undefined

/** Opens the dialog; resolves `true` once a key is accepted, `false` on cancel. */
function askForAccessKey(reason: AccessKeyReason): Promise<boolean> {
  settleAccessKeyRequest?.(false)
  accessKeyRequest.set({
    reason,
    canSignIn: !!remoteVersionsConfig.get()?.provider.signIn,
  })
  return new Promise((resolve) => {
    settleAccessKeyRequest = (ok) => {
      settleAccessKeyRequest = undefined
      accessKeyRequest.set(undefined)
      resolve(ok)
    }
  })
}

/** The dialog's Continue: checks the key with the server before keeping it. */
export async function submitAccessKey(key: string): Promise<void> {
  const request = accessKeyRequest.get()
  if (!request) return
  const trimmed = key.trim()
  accessKeyRequest.set({...request, error: undefined, checking: true})
  try {
    const access = await provider().checkAccess(trimmed)
    provider().accessKey?.set(trimmed)
    remoteAccess.set({state: 'ok', access})
    settleAccessKeyRequest?.(true)
  } catch (e) {
    const message =
      e instanceof RemoteVersionsError &&
      (e.code === 'unauthorized' || e.code === 'forbidden')
        ? 'Key not recognised for this site.'
        : (e as Error).message
    accessKeyRequest.set({...request, checking: false, error: message})
  }
}

/**
 * The dialog's "Sign in with Google". Call it straight from the click: the
 * popup opens before anything is awaited.
 */
export async function startSignIn(): Promise<void> {
  const request = accessKeyRequest.get()
  const signIn = remoteVersionsConfig.get()?.provider.signIn
  if (!request || !signIn || request.signingIn) return
  const attempt = signIn.start()
  accessKeyRequest.set({...request, error: undefined, signingIn: true})
  const result = await attempt
  if (accessKeyRequest.get() !== undefined) {
    if (result.ok) {
      remoteAccess.set({state: 'unknown'})
      settleAccessKeyRequest?.(true)
    } else {
      accessKeyRequest.set({
        ...request,
        signingIn: false,
        // The person closed the window on purpose: no scolding.
        error: result.error === 'cancelled' ? undefined : result.message,
      })
    }
  }
}

export function cancelAccessKey() {
  cancelSignIn()
  settleAccessKeyRequest?.(false)
}

/**
 * The toolbar's "Sign in with Google", without the dialog. Call it straight
 * from the click: the popup opens before anything is awaited. Resolves with
 * what to tell the person if it failed.
 */
export async function signInToStudio(): Promise<string | undefined> {
  const signIn = remoteVersionsConfig.get()?.provider.signIn
  if (!signIn) return undefined
  const result = await signIn.start()
  if (result.ok) {
    remoteAccess.set({state: 'unknown'})
    return undefined
  }
  // The person closed the window on purpose: no scolding.
  return result.error === 'cancelled' ? undefined : result.message
}

/** Closes a sign-in window that's still open. */
export function cancelSignIn() {
  remoteVersionsConfig.get()?.provider.signIn?.cancel()
}

/** Signs out of the versions server (and so ends agent connections). */
export async function signOutOfStudio(): Promise<void> {
  await remoteVersionsConfig.get()?.provider.signIn?.signOut()
  remoteAccess.set({state: 'unknown'})
}

/** The panel footer's "Forget key", for shared machines. */
export function forgetAccessKey() {
  remoteVersionsConfig.get()?.provider.accessKey?.set(undefined)
  remoteAccess.set({state: 'unknown'})
}

/**
 * The server refused this access: forgets what it refused, the sign-in or
 * else the key. A key that is also held then takes over from the sign-in.
 */
export function dropRefusedAccess(
  p: RemoteVersionsProvider,
  signedOutHint: string,
) {
  if (p.signIn?.session()) {
    p.signIn.expire()
    notify.info('You were signed out', signedOutHint, [], true)
  } else {
    forgetAccessKey()
  }
}

/**
 * Runs `fn` against the provider, asking for an access key first when there
 * is none, and again (once) when the server rejects the stored one.
 * Resolves `undefined` if the person cancels the dialog. Versions on this
 * computer need no access, so there it just runs `fn`.
 */
export async function withAccess<T>(
  reason: AccessKeyReason,
  fn: (p: RemoteVersionsProvider) => Promise<T>,
  place: VersionPlace = 'remote',
): Promise<T | undefined> {
  const p = versionsProviderFor(place)
  const hasAccess = () =>
    !!p.signIn?.session() || !p.accessKey || p.accessKey.has()
  if (!hasAccess()) {
    if (!(await askForAccessKey(reason))) return undefined
  }
  try {
    return await fn(p)
  } catch (e) {
    if (
      (p.accessKey || p.signIn) &&
      e instanceof RemoteVersionsError &&
      (e.code === 'unauthorized' || e.code === 'no-key')
    ) {
      dropRefusedAccess(p, 'Sign in again to go on.')
      if (!(await askForAccessKey(reason))) return undefined
      return await fn(p)
    }
    throw e
  }
}

/** A version with its states, and where it's kept. */
export type FullVersion = RemoteVersion & PlacedVersion

/**
 * Fetched versions. A version's states never change (only its label and
 * status do), so the row summary, preview, merge and download share one
 * fetch per version.
 */
const versionCache = new Map<string, Promise<RemoteVersion>>()

/** Fetches a version once; later calls reuse it. Doesn't ask for a key. */
export function fetchVersionOnce(
  p: RemoteVersionsProvider,
  {projectId, id, place}: VersionRef,
): Promise<RemoteVersion> {
  const key = `${place}/${projectId}/${id}`
  let version = versionCache.get(key)
  if (!version) {
    version = p.get(projectId, id)
    version.catch(() => versionCache.delete(key))
    versionCache.set(key, version)
  }
  return version
}

/**
 * A version's full record, fetched once (asking for a key if needed). Pass
 * the row's metadata so a rename or status change since the fetch shows.
 */
export async function getVersion(
  ref: VersionRef | PlacedVersion,
): Promise<FullVersion | undefined> {
  const version = await withAccess(
    'view',
    (p) => fetchVersionOnce(p, ref),
    ref.place,
  )
  return version && {...version, ...ref}
}

/** False when the provider needs a key and has none (refreshes then wait). */
export function hasAccessKey(): boolean {
  const p = remoteVersionsConfig.get()?.provider
  return !!p?.signIn?.session() || !p?.accessKey || p.accessKey.has()
}

// ---------------------------------------------------------------------------
// Versions panel

/** Bumped whenever this page saves or changes versions, so lists refresh. */
export const versionsChanged = new Atom<number>(0)

/** Whether the versions panel has the details pane's slot. */
export const versionsPanelOpen = new Atom<boolean>(false)

export function toggleVersionsPanel(open?: boolean) {
  versionsPanelOpen.set(open ?? !versionsPanelOpen.get())
}

// ---------------------------------------------------------------------------
// Row actions

export function bumpVersionsChanged() {
  versionsChanged.set(versionsChanged.get() + 1)
}

/** Runs a panel action, and toasts on failure. */
export async function runVersionAction<T>(
  what: string,
  place: VersionPlace,
  fn: (p: RemoteVersionsProvider) => Promise<T>,
): Promise<{ok: true; value: NonNullable<T>} | {ok: false}> {
  try {
    const value = await withAccess('view', fn, place)
    if (value === undefined) return {ok: false} // cancelled the key dialog
    return {ok: true, value: value as NonNullable<T>}
  } catch (e) {
    // Someone else changed it first: show what it is now.
    if (e instanceof RemoteVersionsError && e.code === 'conflict')
      bumpVersionsChanged()
    notify.error(`Couldn't ${what}`, (e as Error).message, [], true)
    return {ok: false}
  }
}

/**
 * Whether to offer Rename and Delete on a version. Someone who is only signed
 * in may change their own; a key may change any. The server decides for real.
 */
export function canChangeVersion(version: PlacedVersion): boolean {
  if (version.place === 'computer') return true
  const p = remoteVersionsConfig.get()?.provider
  const person = p?.signIn?.person()
  return !person || !!p?.accessKey?.has() || version.author.id === person.id
}

export const MAX_LABEL_LENGTH = 120

/** Trimmed, non-empty, at most 120 characters; `undefined` when invalid. */
export function cleanVersionLabel(label: string): string | undefined {
  const trimmed = label.trim()
  if (!trimmed || trimmed.length > MAX_LABEL_LENGTH) return undefined
  return trimmed
}

export async function renameVersion(
  {projectId, id, place}: VersionRef,
  label: string,
): Promise<boolean> {
  const clean = cleanVersionLabel(label)
  if (!clean) return false
  const r = await runVersionAction('rename the version', place, (p) =>
    p.update(projectId, id, {label: clean}),
  )
  if (r.ok) bumpVersionsChanged()
  return r.ok
}

/** Who answers, for servers that only know a key. */
export function statusAuthor(): {name: string} | undefined {
  const name = signedInPerson.get()?.name || getAuthorName()
  return name ? {name} : undefined
}

/** Versions this page merged or dismissed: no need to say who did. */
export const answeredHere = new Set<string>()

/** Versions whose status this page is changing right now. */
export const changingStatus = new Set<string>()

/** @param from - only change it from this status, if someone else was faster */
export async function setVersionStatus(
  {projectId, id, place}: VersionRef,
  status: VersionStatus,
  from?: VersionStatus,
): Promise<boolean> {
  changingStatus.add(id)
  const r = await runVersionAction('update the version', place, (p) =>
    p.update(
      projectId,
      id,
      place === 'computer'
        ? {status}
        : {status, fromStatus: from, by: statusAuthor()},
    ),
  )
  changingStatus.delete(id)
  if (r.ok) {
    if (status === 'open') answeredHere.delete(id)
    else answeredHere.add(id)
    bumpVersionsChanged()
  }
  return r.ok
}

export async function deleteVersion({
  projectId,
  id,
  place,
}: VersionRef): Promise<boolean> {
  const r = await runVersionAction('delete the version', place, async (p) => {
    await p.remove(projectId, id)
    return true
  })
  if (r.ok) bumpVersionsChanged()
  return r.ok
}

export async function restoreVersion({
  projectId,
  id,
  place,
}: VersionRef): Promise<boolean> {
  const r = await runVersionAction('restore the version', place, (p) =>
    p.restore(projectId, id),
  )
  if (r.ok) bumpVersionsChanged()
  return r.ok
}

/** Dev mode's JSON button: downloads the version's saved state. */
export async function downloadVersionJson(ref: VersionRef): Promise<void> {
  const {projectId, id, place} = ref
  const r = await runVersionAction('download the version', place, (p) =>
    fetchVersionOnce(p, ref),
  )
  if (!r.ok) return
  const {label, state} = r.value
  const safeLabel = label.replace(/[^\w\d'_\-]+/g, ' ').trim() || id
  downloadFile(stringifyProjectState(state), `${projectId}-${safeLabel}.json`)
}

// ---------------------------------------------------------------------------
// Save version

const AUTHOR_STORAGE_KEY = 'backstage.remoteVersions.author'

/** "Your name", remembered in this browser. */
export function getAuthorName(): string {
  try {
    return localStorage.getItem(AUTHOR_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setAuthorName(name: string) {
  try {
    localStorage.setItem(AUTHOR_STORAGE_KEY, name.trim())
  } catch {
    // Blocked storage: asked again next time.
  }
}

const SAVE_PLACE_STORAGE_KEY = 'backstage.versions.savePlace'

/** Where Save version saves: the last choice, else the versions server. */
export function getSavePlace(): VersionPlace {
  const places = versionPlaces()
  if (places.length < 2) return places[0] ?? 'remote'
  try {
    return localStorage.getItem(SAVE_PLACE_STORAGE_KEY) === 'computer'
      ? 'computer'
      : 'remote'
  } catch {
    return 'remote'
  }
}

export function setSavePlace(place: VersionPlace) {
  try {
    localStorage.setItem(SAVE_PLACE_STORAGE_KEY, place)
  } catch {
    // Blocked storage: starts on the versions server again next time.
  }
}

type SaveVersionPhase =
  | {type: 'idle'}
  | {type: 'saving'}
  | {type: 'saved'; versions: RemoteVersionMeta[]}

/** What the Save version button shows. */
export const saveVersionPhase = new Atom<SaveVersionPhase>({type: 'idle'})

const EMPTY_BASE = (definitionVersion: string): OnDiskState =>
  ({
    sheetsById: {},
    revisionHistory: [],
    definitionVersion,
  }) as unknown as OnDiskState

type PendingProjectChange = {
  projectId: ProjectId
  state: OnDiskState
  baseState: OnDiskState
  changed: number
  sheets: string[]
  /** Each changed prop, sorted by sheet, object and path. */
  props: ChangedProp[]
  /** False when the project has no saved state, so `baseState` is empty. */
  hasSavedState: boolean
}

/**
 * A project's current historic state, read without side effects. For display
 * (counts, revision lookups): `createContentOfSaveFile()` adds a revision
 * every time it runs, so it's only for what actually gets saved.
 */
export function currentProjectState(
  projectId: string,
): OnDiskState | undefined {
  return val(
    getStudio().atomP.historic.coreByProject[projectId as ProjectId],
  ) as OnDiskState | undefined
}

/**
 * A project's state as it would be saved: the person's own, without the edits
 * of an agent's pending preview. Read this for anything that is written back.
 */
export function ownProjectState(projectId: string): OnDiskState | undefined {
  return val(
    getStudio().atomP.$persistent.historic.innerState.coreByProject[
      projectId as ProjectId
    ],
  ) as OnDiskState | undefined
}

/**
 * Each project's state against what this build shipped, changed ones first.
 *
 * @param forSave - build the states to save there (for `remote`, that adds a
 * revision; call once, when saving). Default: read-only, for display.
 */
export function pendingProjectChanges({
  forSave,
}: {forSave?: VersionPlace} = {}): PendingProjectChange[] {
  const projects = versionedProjects(val(getStudio().projectsP))
  const out: PendingProjectChange[] = []
  for (const project of Object.values(projects)) {
    if (!project) continue
    const projectId = project.address.projectId as ProjectId
    const state =
      forSave === 'remote'
        ? getStudio().createContentOfSaveFile(projectId)
        : forSave === 'computer'
          ? getStudio().createSnapshot(projectId)
          : currentProjectState(projectId)
    if (!state) continue
    const saved = getSavedProjectState(project)
    const baseState = saved ?? EMPTY_BASE(state.definitionVersion)
    const props = listChangedProps(
      baseState as unknown as {sheetsById: Record<string, unknown>},
      state as unknown as {sheetsById: Record<string, unknown>},
    )
    out.push({
      projectId,
      state,
      baseState,
      props,
      hasSavedState: saved !== undefined,
      ...summarizeChangedProps(props),
    })
  }
  return out.sort((a, b) => b.changed - a.changed)
}

/**
 * How many props differ from the projects' saved state files: the count the
 * "Unsaved changes" status shows. Projects without a saved state don't
 * count, as they never show as unsaved.
 */
export function unsavedPropCount(): number {
  return pendingProjectChanges()
    .filter((p) => p.hasSavedState)
    .reduce((n, p) => n + p.changed, 0)
}

let savedTimer: ReturnType<typeof setTimeout> | undefined

/** Drops the projects the dev server has no config for, and says which. */
function configuredOnly(changes: PendingProjectChange[]) {
  const status = devServerStatus.get()
  // Not connected: let the save itself report that.
  if (status.state !== 'connected') return changes
  const known = (c: PendingProjectChange) =>
    status.projects.includes(c.projectId)
  warnNotConfigured(
    changes.filter((c) => !known(c)).map((c) => c.projectId),
    status.configError,
  )
  return changes.filter(known)
}

/**
 * Saves one version per project that differs from the build (or the only
 * project, when nothing differs: saving a checkpoint is still useful).
 * Resolves the saved versions, or `undefined` when cancelled or failed.
 */
export async function saveVersion(input: {
  label: string
  note?: string
  /** Not needed while signed in: the signed-in person is the author. */
  authorName?: string
  /** Default: the versions server. */
  place?: VersionPlace
}): Promise<RemoteVersionMeta[] | undefined> {
  if (saveVersionPhase.get().type === 'saving') return undefined
  const place = input.place ?? 'remote'
  const config = remoteVersionsConfig.get()
  if (place === 'remote' && !config) return undefined
  if (input.authorName) setAuthorName(input.authorName)

  const pending = pendingProjectChanges({forSave: place})
  let toSave = pending.filter((p) => p.changed > 0)
  if (toSave.length === 0 && pending.length === 1) toSave.push(pending[0])
  if (toSave.length === 0) {
    notify.info(
      'Nothing to save',
      "This page's state matches the build.",
      [],
      true,
    )
    return undefined
  }

  if (place === 'computer') {
    toSave = configuredOnly(toSave)
    if (toSave.length === 0) return undefined
  }

  saveVersionPhase.set({type: 'saving'})
  try {
    const save = async (p: RemoteVersionsProvider) => {
      const out: RemoteVersionMeta[] = []
      for (const change of toSave) {
        out.push(
          await p.save(change.projectId, {
            state: change.state as never,
            baseState: change.baseState as never,
            label: input.label,
            note: input.note || undefined,
            // Read when saving: signing in may happen in `withAccess`.
            author: {
              name:
                p.signIn?.person()?.name ||
                input.authorName?.trim() ||
                (place === 'computer' || p.inBrowser ? 'You' : 'Unknown'),
            },
            source: {
              env: config?.mode ?? 'dev',
              url: typeof location === 'undefined' ? undefined : location.href,
            },
            summary: {changed: change.changed, sheets: change.sheets},
          }),
        )
      }
      return out
    }
    const saved = await withAccess('save', save, place)
    if (!saved) {
      saveVersionPhase.set({type: 'idle'})
      return undefined
    }
    saveVersionPhase.set({type: 'saved', versions: saved})
    versionsChanged.set(versionsChanged.get() + 1)
    if (savedTimer !== undefined) clearTimeout(savedTimer)
    savedTimer = setTimeout(() => saveVersionPhase.set({type: 'idle'}), 1800)
    return saved
  } catch (e) {
    saveVersionPhase.set({type: 'idle'})
    notify.error("Couldn't save the version", (e as Error).message, [], true)
    return undefined
  }
}
