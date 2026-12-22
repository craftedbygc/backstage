import {Atom} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {notify} from '@unseenco/backstage/studio/notify'
import {getVersion} from './remoteVersions'
import type {RemoteVersion, RemoteVersionMeta} from './types'

/**
 * Previewing a remote version: its state is laid over the project with a
 * temporary transaction, which only changes what Studio shows. The person's
 * own state (what's persisted, published and saved) stays underneath, and
 * Exit preview discards the overlay. A reload ends the preview, since
 * temporary transactions aren't persisted.
 */
export type PreviewState =
  | {
      type: 'previewing'
      projectId: string
      version: RemoteVersion
      /** Someone deleted it on the server while it was being previewed. */
      deletedRemotely?: boolean
    }
  | {type: 'editing'; projectId: string; version: RemoteVersion}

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
export async function togglePreview(
  projectId: string,
  versionId: string,
  latest?: RemoteVersionMeta,
) {
  const current = previewState.get()
  if (current?.type === 'previewing' && current.version.id === versionId) {
    exitPreview()
    return
  }
  previewLoading.set(versionId)
  try {
    const version = await getVersion(projectId, versionId, latest)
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
 * Makes the previewed version the working state (one undoable step). Its
 * base stays what this build shipped, so Save version compares against that.
 */
export function editFromPreviewedVersion() {
  const current = previewState.get()
  if (current?.type !== 'previewing') return
  dropOverlay()
  setProjectState(
    current.projectId,
    current.version.state as unknown as OnDiskState,
    false,
  )
  previewState.set({
    type: 'editing',
    projectId: current.projectId,
    version: current.version,
  })
}

export function dismissEditingNotice() {
  if (previewState.get()?.type === 'editing') previewState.set(undefined)
}

/** The panel calls this after listing: flags a previewed version that's gone. */
export function notePreviewedVersionListed(
  projectId: string,
  listedIds: string[],
) {
  const current = previewState.get()
  if (
    current?.type === 'previewing' &&
    current.projectId === projectId &&
    !current.deletedRemotely &&
    !listedIds.includes(current.version.id)
  ) {
    previewState.set({...current, deletedRemotely: true})
  }
}
