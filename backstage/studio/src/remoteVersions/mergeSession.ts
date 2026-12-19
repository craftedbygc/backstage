import {Atom} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import {publishToProject} from '@unseenco/backstage/studio/devServer/publish'
import {generateDiskStateRevision} from '@unseenco/backstage/studio/StudioStore/generateDiskStateRevision'
import {downloadFile} from '@unseenco/backstage/studio/utils/downloadFile'
import type {MergePick, MergePlan} from './merge/diff3'
import {
  applyMerge,
  diff3,
  pickAll,
  resetPicks,
  setPick,
  unresolvedCount,
} from './merge/diff3'
import {exitPreview, previewState} from './preview'
import {
  currentProjectState,
  setVersionStatus,
  withAccess,
} from './remoteVersions'
import type {RemoteVersion, RemoteVersionsProvider} from './types'

/**
 * The merge dialog's state: a remote version (theirs) merged into the local
 * state (mine), from the state the remote build shipped (base).
 */
export type MergeSession =
  | {type: 'loading'; projectId: string; versionId: string}
  | {
      type: 'ready'
      projectId: string
      version: RemoteVersion
      base: OnDiskState
      theirs: OnDiskState
      mine: OnDiskState
      plan: MergePlan
      /** Set while Apply runs. */
      applying?: 'apply' | 'save'
    }

export const mergeSession = new Atom<MergeSession | undefined>(undefined)

const asState = (v: unknown) => v as OnDiskState

/** Opens the merge dialog for a version. */
export async function openMerge(projectId: string, versionId: string) {
  if (mergeSession.get()) return
  // Merge against the person's own state, not a previewed one.
  if (previewState.get()?.type === 'previewing') exitPreview()
  const mine = currentProjectState(projectId)
  if (!mine) {
    notify.error(
      "Couldn't merge",
      `Project ${projectId} isn't loaded.`,
      [],
      true,
    )
    return
  }
  mergeSession.set({type: 'loading', projectId, versionId})
  try {
    const version = await withAccess('view', (p) => p.get(projectId, versionId))
    if (!version) {
      mergeSession.set(undefined)
      return
    }
    const base = asState(version.baseState)
    const theirs = asState(version.state)
    mergeSession.set({
      type: 'ready',
      projectId,
      version,
      base,
      theirs,
      mine,
      plan: diff3(base, theirs, mine),
    })
  } catch (e) {
    mergeSession.set(undefined)
    notify.error("Couldn't open the version", (e as Error).message, [], true)
  }
}

export function closeMerge() {
  const s = mergeSession.get()
  if (s?.type === 'ready' && s.applying) return
  mergeSession.set(undefined)
}

function updatePlan(fn: (plan: MergePlan) => MergePlan) {
  const s = mergeSession.get()
  if (s?.type !== 'ready' || s.applying) return
  mergeSession.set({...s, plan: fn(s.plan)})
}

export function setMergePick(changeId: string, pick: MergePick | null) {
  updatePlan((plan) => setPick(plan, changeId, pick))
}

/** Bulk: the same pick for every change. */
export function pickAllChanges(pick: MergePick) {
  updatePlan((plan) => pickAll(plan, pick))
}

/** Bulk: back to the automatic picks, conflicts unresolved. */
export function restoreAutoMerge() {
  updatePlan(resetPicks)
}

function mergedState(
  s: Extract<MergeSession, {type: 'ready'}>,
): OnDiskState | undefined {
  if (unresolvedCount(s.plan) > 0) return undefined
  return applyMerge(
    s.plan,
    s.base,
    s.theirs,
    s.mine,
    generateDiskStateRevision(),
  )
}

export function downloadMergedJson() {
  const s = mergeSession.get()
  if (s?.type !== 'ready') return
  const merged = mergedState(s)
  if (!merged) return
  downloadFile(JSON.stringify(merged, null, 2), `${s.projectId}-merged.json`)
}

/**
 * Writes the merged state to Studio in one undoable step. With `save`, also
 * writes the project file (as Publish does) and marks the version merged.
 */
export async function applyMergeSession({save}: {save: boolean}) {
  const s = mergeSession.get()
  if (s?.type !== 'ready' || s.applying) return
  const merged = mergedState(s)
  if (!merged) return

  // Someone may have edited since the dialog opened: merge against that.
  const current = currentProjectState(s.projectId)
  if (current && current !== s.mine) {
    const plan = diff3(s.base, s.theirs, current)
    notify.warning(
      'Local state changed',
      'The project changed while the merge was open, so the changes were compared again. Check them and apply again.',
      [],
      true,
    )
    mergeSession.set({...s, mine: current, plan})
    return
  }

  mergeSession.set({...s, applying: save ? 'save' : 'apply'})
  getStudio().transaction(({drafts}) => {
    drafts.historic.coreByProject[s.projectId as ProjectId] = merged as never
  })

  if (!save) {
    mergeSession.set(undefined)
    notify.success(
      `Merged “${s.version.label}”`,
      "Studio's state in this browser is updated. Publish to save it to the project.",
      [],
      true,
    )
    return
  }

  const outcome = await publishToProject([s.projectId as ProjectId])
  mergeSession.set(undefined)
  if (outcome === 'saved' || outcome === 'downloaded') {
    await setVersionStatus(s.projectId, s.version.id, 'merged')
    notify.success(
      `Merged “${s.version.label}”`,
      outcome === 'saved'
        ? 'Saved to the project and marked merged.'
        : 'The project file was downloaded and the version marked merged.',
      [],
      true,
    )
  } else {
    notify.warning(
      `Merged “${s.version.label}” into Studio`,
      "The project file wasn't saved, so the version stays open. Publish when you're ready.",
      [],
      true,
    )
  }
}

// ---------------------------------------------------------------------------
// The dev panel's Changes column

export type VersionChangeSummary = {
  /** Units the version changes (one-sided or conflicting). */
  changed: number
  conflicts: number
}

/** Keyed by the local state object, which every edit replaces. */
const summaryCache = new WeakMap<
  OnDiskState,
  Map<string, Promise<VersionChangeSummary>>
>()

/**
 * Fetched versions. A version's states never change (only its label and
 * status do), so each is fetched once, not again after every local edit.
 */
const versionCache = new Map<string, Promise<RemoteVersion>>()

function fetchVersionOnce(
  provider: RemoteVersionsProvider,
  projectId: string,
  versionId: string,
): Promise<RemoteVersion> {
  const key = `${projectId}/${versionId}`
  let version = versionCache.get(key)
  if (!version) {
    version = provider.get(projectId, versionId)
    version.catch(() => versionCache.delete(key))
    versionCache.set(key, version)
  }
  return version
}

/**
 * How a version would merge into the local state, for the dev panel. Cached
 * per version and local state. Doesn't ask for a key: the panel only shows
 * rows once it has one.
 */
export function versionChangeSummary(
  provider: RemoteVersionsProvider,
  projectId: string,
  versionId: string,
): Promise<VersionChangeSummary> | undefined {
  const mine = currentProjectState(projectId)
  if (!mine) return undefined
  let byVersion = summaryCache.get(mine)
  if (!byVersion) summaryCache.set(mine, (byVersion = new Map()))
  const cache = byVersion
  const key = `${projectId}/${versionId}`
  let summary = cache.get(key)
  if (!summary) {
    summary = fetchVersionOnce(provider, projectId, versionId).then(
      (version) => {
        const plan = diff3(
          asState(version.baseState),
          asState(version.state),
          mine,
        )
        return {
          changed: plan.changes.filter(
            (c) => c.side === 'theirs' || c.side === 'conflict',
          ).length,
          conflicts: plan.conflicts,
        }
      },
    )
    summary.catch(() => cache.delete(key))
    cache.set(key, summary)
  }
  return summary
}
