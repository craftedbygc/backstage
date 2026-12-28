import {Atom, val} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {projectStateContentHash} from '@unseenco/backstage-shared/utils/projectStateContentHash'
import {stringifyProjectState} from '@unseenco/backstage-shared/utils/stringifyProjectState'
import {versionedProjects} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import {projectHasUnpublishedChanges} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {
  getSavedProjectState,
  setWrittenProjectState,
} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {
  downloadFile,
  projectStateFileName,
} from '@unseenco/backstage/studio/utils/downloadFile'
import {warnNotConfigured} from './notConfigured'
import {
  checkDevServer,
  devServerStatus,
  readProjectStateFile,
  writeProjectStateFile,
} from './devServerClient'

type PublishPhase =
  {type: 'idle'} | {type: 'saving'} | {type: 'saved'; paths: string[]}

/** What the Publish button shows. */
export const publishPhase = new Atom<PublishPhase>({type: 'idle'})

type PublishConflict = {
  projectId: ProjectId
  /** The state that would have been written, kept so a retry writes the same thing. */
  state: OnDiskState
  /** The project has no saved state, but its file already exists. */
  neverLoaded: boolean
}

/**
 * The expected revision when there's no saved state: no revision has this id,
 * so the dev server writes a new file but won't replace an existing one.
 */
const NO_FILE = 'no-file'

/** Files that changed on disk since the page loaded them; drives the confirm dialog. */
export const publishConflicts = new Atom<PublishConflict[]>([])

let savedTimer: ReturnType<typeof setTimeout> | undefined

function showSaved(paths: string[]) {
  publishPhase.set({type: 'saved', paths})
  if (savedTimer !== undefined) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => publishPhase.set({type: 'idle'}), 1800)
}

/** Projects with changes that aren't in their state file yet. */
function changedProjectIds(): ProjectId[] {
  const projects = versionedProjects(val(getStudio().projectsP))
  return Object.values(projects)
    .filter((p) => p && projectHasUnpublishedChanges(p))
    .map((p) => p!.address.projectId as ProjectId)
}

function download(projectIds: ProjectId[]) {
  for (const projectId of projectIds) {
    const state = getStudio().createContentOfSaveFile(projectId)
    downloadFile(stringifyProjectState(state), projectStateFileName(projectId))
  }
  notify.info(
    'Downloaded project state',
    `No Backstage dev server was found, so the state was downloaded instead. Run \`npx backstage dev\` (or add the Vite plugin) to save straight into your project.`,
    [
      {
        title: 'Dev server',
        url: 'https://backstage.unseen.co/docs/guide/manual/dev-server',
      },
    ],
    true,
  )
}

/**
 * Whether the file has the revision we expect but other content: a hand edit or
 * a git merge that the dev server's revision check can't see.
 */
async function wasEditedByHand(
  url: string,
  projectId: ProjectId,
  expected: OnDiskState,
): Promise<boolean> {
  const file = await readProjectStateFile(url, projectId)
  // Missing or unreadable: the write itself reports what's wrong.
  if (!file.ok) return false
  return (
    file.state.revisionHistory[0] === expected.revisionHistory[0] &&
    projectStateContentHash(file.state) !== projectStateContentHash(expected)
  )
}

type WrittenListener = (
  projectId: ProjectId,
  written: OnDiskState,
  /** What was saved before it, if anything. */
  previous: OnDiskState | undefined,
) => void

const writtenListeners = new Set<WrittenListener>()

/** Calls back whenever Studio writes a project's state file. */
export function onProjectWritten(listener: WrittenListener): () => void {
  writtenListeners.add(listener)
  return () => {
    writtenListeners.delete(listener)
  }
}

async function writeAll(
  url: string,
  items: Array<{
    projectId: ProjectId
    state: OnDiskState
    /**
     * What the file should still contain, or `NO_FILE` if it shouldn't exist.
     * Leave out to overwrite anything.
     */
    expect?: OnDiskState | typeof NO_FILE
  }>,
): Promise<{paths: string[]; conflicts: PublishConflict[]}> {
  const paths: string[] = []
  const conflicts: PublishConflict[] = []
  for (const {projectId, state, expect} of items) {
    const neverLoaded = expect === NO_FILE
    const saved = expect === NO_FILE ? undefined : expect
    if (saved && (await wasEditedByHand(url, projectId, saved))) {
      conflicts.push({projectId, state, neverLoaded})
      continue
    }
    const res = await writeProjectStateFile(url, projectId, state, {
      expectRevision: neverLoaded ? NO_FILE : saved?.revisionHistory[0],
    })
    if (res.type === 'saved') {
      const project = val(getStudio().projectsP[projectId])
      const previous = project && getSavedProjectState(project)
      setWrittenProjectState(projectId, state)
      paths.push(res.result.path)
      for (const listener of writtenListeners)
        listener(projectId, state, previous)
    } else if (res.type === 'changedOnDisk') {
      conflicts.push({projectId, state, neverLoaded})
    } else {
      notify.error(`Couldn't save ${projectId}`, res.message, [], true)
    }
  }
  return {paths, conflicts}
}

/**
 * How a publish ended:
 * - `saved`: every project was written to its file (or already matched it)
 * - `downloaded`: no dev server, so the files were downloaded instead
 * - `incomplete`: some weren't written (not configured, changed on disk, busy)
 * - `failed`: the request failed
 */
type PublishOutcome = 'saved' | 'downloaded' | 'incomplete' | 'failed'

/**
 * Writes each project's current state to its file through the dev server.
 * Without a dev server, downloads the files instead.
 *
 * @param projectIds - default: every project with unsaved changes
 */
export async function publishToProject(
  projectIds?: ProjectId[],
): Promise<PublishOutcome> {
  if (publishPhase.get().type === 'saving') return 'incomplete'
  const ids = projectIds ?? changedProjectIds()
  if (ids.length === 0) {
    notify.info(
      'Nothing to publish',
      'Every project already matches its saved state.',
      [],
      true,
    )
    return 'saved'
  }

  publishPhase.set({type: 'saving'})
  try {
    let status = devServerStatus.get()
    if (status.state !== 'connected') status = await checkDevServer()
    if (status.state !== 'connected') {
      download(ids)
      publishPhase.set({type: 'idle'})
      return 'downloaded'
    }

    const configured = ids.filter(
      (id) => status.state === 'connected' && status.projects.includes(id),
    )
    const missing = ids.filter((id) => !configured.includes(id))
    warnNotConfigured(missing, status.configError)

    const projects = val(getStudio().projectsP)
    const {paths, conflicts} = await writeAll(
      status.url,
      configured.map((projectId) => {
        const project = projects[projectId]
        return {
          projectId,
          state: getStudio().createContentOfSaveFile(projectId),
          expect: (project && getSavedProjectState(project)) ?? NO_FILE,
        }
      }),
    )

    if (conflicts.length > 0) publishConflicts.set(conflicts)
    if (paths.length > 0) showSaved(paths)
    else publishPhase.set({type: 'idle'})
    return paths.length === ids.length ? 'saved' : 'incomplete'
  } catch (e) {
    publishPhase.set({type: 'idle'})
    notify.error('Publish failed', (e as Error).message, [], true)
    return 'failed'
  }
}

/** Answers the "changed on disk" dialog. */
export async function resolvePublishConflicts(replace: boolean) {
  const conflicts = publishConflicts.get()
  publishConflicts.set([])
  if (!replace || conflicts.length === 0) return

  const status = devServerStatus.get()
  if (status.state !== 'connected') {
    download(conflicts.map((c) => c.projectId))
    return
  }
  publishPhase.set({type: 'saving'})
  const {paths} = await writeAll(
    status.url,
    conflicts.map(({projectId, state}) => ({projectId, state})),
  )
  if (paths.length > 0) showSaved(paths)
  else publishPhase.set({type: 'idle'})
}
