import type {RemoteVersionsProvider} from '@unseenco/backstage/studio'

/**
 * Versions kept in this browser's `localStorage`, for a demo anyone can try
 * without a versions server or an account. Nothing is sent anywhere.
 */

type Version = Awaited<ReturnType<RemoteVersionsProvider['get']>>
type Stored = Version & {deletedAt?: string}

/** A version a visitor finds already there. */
export type SampleVersion = {
  label: string
  note: string
  /** How long before the first visit it says it was saved. */
  hoursAgo: number
  state: Version['state']
  summary: Version['summary']
}

/** Deleted versions kept for Undo, newest first. */
const KEPT_DELETED = 5

const SITE = 'browser'

export function browserVersionsProvider({
  key,
  projectId,
  baseState,
  samples,
  storage = () => localStorage,
}: {
  /** The `localStorage` key. */
  key: string
  /** The project the samples belong to. */
  projectId: string
  /** The saved state the samples were made from. */
  baseState: Version['baseState']
  samples: SampleVersion[]
  /** Reading `localStorage` throws where it is blocked, so this is lazy. */
  storage?: () => Pick<Storage, 'getItem' | 'setItem'>
}): RemoteVersionsProvider {
  const newId = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

  const record = (
    project: string,
    input: Parameters<RemoteVersionsProvider['save']>[1],
    createdAt = new Date().toISOString(),
    id = newId(),
  ): Stored => ({
    id,
    site: SITE,
    projectId: project,
    label: input.label,
    note: input.note,
    author: input.author,
    createdAt,
    updatedAt: createdAt,
    source: input.source ?? {env: 'remote'},
    revision: input.state.revisionHistory[0] ?? id,
    baseRevision: input.baseState.revisionHistory[0],
    definitionVersion: input.state.definitionVersion,
    summary: input.summary ?? {changed: 0, sheets: []},
    status: 'open',
    state: input.state,
    baseState: input.baseState,
  })

  const seed = () =>
    samples.map(({hoursAgo, ...sample}, i) =>
      record(
        projectId,
        {...sample, baseState, author: {name: 'Sample'}},
        new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
        `sample-${i + 1}`,
      ),
    )

  /** Used when storage can't be read or written: lasts until reload. */
  let memory: Stored[] | undefined

  /** Read each time, so two tabs see each other's changes. */
  function read(): Stored[] {
    try {
      const stored = storage().getItem(key)
      if (stored) return JSON.parse(stored) as Stored[]
    } catch {
      // Blocked or damaged storage starts over from the samples.
    }
    return (memory ??= seed())
  }

  function write(versions: Stored[]) {
    const deleted = versions
      .filter((v) => v.deletedAt)
      .sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!))
    const dropped = new Set(deleted.slice(KEPT_DELETED))
    const kept = versions.filter((v) => !dropped.has(v))
    try {
      storage().setItem(key, JSON.stringify(kept))
      memory = undefined
    } catch {
      throw new Error(
        'This browser has no room left, or blocks storage. Delete a version and try again.',
      )
    }
  }

  const meta = ({state: _, baseState: __, ...version}: Stored) => version

  function find(versions: Stored[], project: string, id: string) {
    const version = versions.find((v) => v.projectId === project && v.id === id)
    if (!version) throw new Error('This version no longer exists.')
    return version
  }

  function change(project: string, id: string, edit: (v: Stored) => void) {
    const versions = read()
    const version = find(versions, project, id)
    edit(version)
    version.updatedAt = new Date().toISOString()
    write(versions)
    return meta(version)
  }

  return {
    site: SITE,
    inBrowser: true,
    async checkAccess() {
      return {site: {id: SITE, name: 'This browser'}}
    },
    async list(project, query) {
      const items = read()
        .filter(
          (v) =>
            v.projectId === project &&
            !v.deletedAt &&
            (!query?.status || v.status === query.status),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(meta)
      return {items}
    },
    async get(project, id) {
      return find(read(), project, id)
    },
    async save(project, input) {
      const version = record(project, input)
      write([...read(), version])
      return meta(version)
    },
    async update(project, id, {label, note, status, by}) {
      return change(project, id, (v) => {
        if (label !== undefined) v.label = label
        if (note !== undefined) v.note = note ?? undefined
        if (status) {
          v.status = status
          v.resolution =
            status === 'open'
              ? undefined
              : {at: new Date().toISOString(), by: by ?? {name: 'You'}}
        }
      })
    },
    async remove(project, id) {
      change(project, id, (v) => {
        v.deletedAt = new Date().toISOString()
      })
    },
    async restore(project, id) {
      return change(project, id, (v) => {
        delete v.deletedAt
      })
    },
  }
}
