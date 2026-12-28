import {Atom, val} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {notify} from '@unseenco/backstage/studio/notify'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {getVersion} from './remoteVersions'
import type {FullVersion} from './remoteVersions'
import type {PlacedVersion, VersionPlace, VersionRef} from './types'

/**
 * Previewing a saved version: its state is laid over the project with a
 * temporary transaction, which only changes what Studio shows. The person's
 * own state (what's persisted, published and saved) stays underneath, and
 * Exit preview discards the overlay. A reload ends the preview, since
 * temporary transactions aren't persisted.
 */
type PreviewState =
  | {
      type: 'previewing'
      projectId: string
      version: FullVersion
      /** It was deleted while it was being previewed. */
      deletedRemotely?: boolean
    }
  | {type: 'editing'; projectId: string; version: FullVersion}

export const previewState = new Atom<PreviewState | undefined>(undefined)

/** Id of the version being fetched for preview, for the row's spinner state. */
export const previewLoading = new Atom<string | undefined>(undefined)

let overlay: CommitOrDiscard | undefined

function dropOverlay() {
  overlay?.discard()
  overlay = undefined
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

function setProjectState(
  projectId: string,
  state: OnDiskState,
  temporary: boolean,
): CommitOrDiscard | undefined {
  const write = ({drafts}: {drafts: {historic: {coreByProject: any}}}) => {
    drafts.historic.coreByProject[projectId as ProjectId] = clone(state)
  }
  if (temporary) return getStudio().tempTransaction(write as never)
  getStudio().transaction(write as never, {beneathPreview: true})
  return undefined
}

/** Previews the version, or ends the preview if it's the one showing. */
export async function togglePreview(ref: VersionRef | PlacedVersion) {
  const {projectId, id: versionId} = ref
  const current = previewState.get()
  if (current?.type === 'previewing' && current.version.id === versionId) {
    exitPreview()
    return
  }
  previewLoading.set(versionId)
  try {
    const version = await getVersion(ref)
    if (!version) return
    dropOverlay()
    overlay = setProjectState(
      projectId,
      version.state as unknown as OnDiskState,
      true,
    )
    previewState.set({type: 'previewing', projectId, version})
  } catch (e) {
    notify.error("Couldn't preview the version", (e as Error).message, [], true)
  } finally {
    if (previewLoading.get() === versionId) previewLoading.set(undefined)
  }
}

/** Back to the person's own state. */
export function exitPreview() {
  dropOverlay()
  previewState.set(undefined)
}

/**
 * A version's state, ready to become the working state. The version may be
 * older than the saved state file. Its history then lacks the file's
 * revision, and on the next load Studio would ask whether to keep the
 * browser's state or the file's.
 */
function stateToEdit(projectId: string, version: FullVersion): OnDiskState {
  const state = version.state as unknown as OnDiskState
  const project = val(getStudio().projectsP[projectId as ProjectId])
  const saved = project && getSavedProjectState(project)?.revisionHistory[0]
  if (!saved || state.revisionHistory.includes(saved)) return state
  const [head, ...rest] = state.revisionHistory
  return {...state, revisionHistory: [head, saved, ...rest].slice(0, 50)}
}

/**
 * Makes a version the working state (one undoable step). Its base stays what
 * this build shipped, so Save version compares against that.
 */
function editFrom(projectId: string, version: FullVersion) {
  dropOverlay()
  setProjectState(projectId, stateToEdit(projectId, version), false)
  previewState.set({type: 'editing', projectId, version})
}

export function editFromPreviewedVersion() {
  const current = previewState.get()
  if (current?.type !== 'previewing') return
  editFrom(current.projectId, current.version)
}

/** "Use this version": edits from it without previewing it first. */
export async function applyVersion(ref: VersionRef | PlacedVersion) {
  try {
    const version = await getVersion(ref)
    if (version) editFrom(ref.projectId, version)
  } catch (e) {
    notify.error("Couldn't use the version", (e as Error).message, [], true)
  }
}

/** A version moved from this computer to the server keeps being previewed. */
export function noteVersionMoved(from: PlacedVersion, to: PlacedVersion) {
  const current = previewState.get()
  if (current?.version.id !== from.id) return
  previewState.set({...current, version: {...current.version, ...to}})
}

export function dismissEditingNotice() {
  if (previewState.get()?.type === 'editing') previewState.set(undefined)
}

/**
 * The panel calls this after listing: flags a previewed version that's gone,
 * until Undo brings it back.
 */
export function notePreviewedVersionListed(
  place: VersionPlace,
  projectId: string,
  listedIds: string[],
) {
  const current = previewState.get()
  if (
    current?.type !== 'previewing' ||
    current.projectId !== projectId ||
    current.version.place !== place
  ) {
    return
  }
  const deletedRemotely = !listedIds.includes(current.version.id)
  if (deletedRemotely !== !!current.deletedRemotely) {
    previewState.set({...current, deletedRemotely})
  }
}
