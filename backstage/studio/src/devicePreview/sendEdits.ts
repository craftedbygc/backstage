import type Project from '@unseenco/backstage/projects/Project'
import type {
  PreviewEdit,
  PreviewOp,
} from '@unseenco/backstage/internal/RemoteSync'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {IScrub} from '@unseenco/backstage/studio/Scrub'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import {isPreviewWindow} from '@unseenco/backstage-shared/remoteEditorWindow'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'

/*
 * What extensions edit in a preview (the Three.js gizmo or orbit camera, say).
 * The window the preview belongs to owns the state, so it makes the same edits.
 * They're made here as well, so they show without a round trip.
 */

type SetAndUnset = Pick<ITransactionPrivateApi, 'set' | 'unset'>
type OpsByProject = Map<Project, PreviewOp[]>

/** Notes down what `set` and `unset` change. */
export function recordEdits({set, unset}: SetAndUnset): {
  api: SetAndUnset
  ops: OpsByProject
} {
  const ops: OpsByProject = new Map()
  const record = <T>(pointer: Pointer<T>, value?: T) => {
    const {root, path} = getPointerParts(pointer)
    if (!isSheetObject(root)) return
    const {project} = root.sheet
    ops.set(project, [
      ...(ops.get(project) ?? []),
      {
        sheet: root.address.sheetId,
        key: root.address.objectKey,
        path,
        ...(value !== undefined && {value}),
      },
    ])
  }
  return {
    api: {
      set(pointer, value) {
        set(pointer, value)
        record(pointer, value)
      },
      unset(pointer) {
        unset(pointer)
        record(pointer)
      },
    },
    ops,
  }
}

export function sendEdits(
  ops: OpsByProject,
  opts?: {undoable?: boolean},
): void {
  for (const [project, projectOps] of ops) {
    project._remoteSync.sendPreviewEdit({
      type: 'transaction',
      ops: projectOps,
      undoable: opts?.undoable,
    })
  }
}

let lastScrubId = 0

/** A scrub that the window the preview belongs to makes too, as one undo step. */
class PreviewScrub implements IScrub {
  private readonly _id = String(lastScrubId++)
  private readonly _projects = new Set<Project>()

  constructor(private readonly _scrub: IScrub) {}

  capture(fn: Parameters<IScrub['capture']>[0]): void {
    let ops: OpsByProject = new Map()
    this._scrub.capture(({set}) => {
      const recorder = recordEdits({set, unset: () => {}})
      fn(recorder.api)
      ops = recorder.ops
    })
    for (const project of ops.keys()) this._projects.add(project)
    this._sendOps(ops)
  }

  reset(): void {
    this._scrub.reset()
    this._sendOps(new Map())
  }

  commit(): void {
    this._scrub.commit()
    this._end(true)
  }

  discard(): void {
    this._scrub.discard()
    this._end(false)
  }

  private _sendOps(ops: OpsByProject) {
    // Each capture replaces the one before it, in every project it touched.
    this._send((project) => ({
      type: 'scrub',
      id: this._id,
      ops: ops.get(project) ?? [],
    }))
  }

  private _end(commit: boolean) {
    this._send(() => ({type: 'endScrub', id: this._id, commit}))
    this._projects.clear()
  }

  private _send(getEdit: (project: Project) => PreviewEdit) {
    for (const project of this._projects) {
      project._remoteSync.sendPreviewEdit(getEdit(project))
    }
  }
}

export function sendScrub(scrub: IScrub): IScrub {
  return isPreviewWindow() ? new PreviewScrub(scrub) : scrub
}

/** `previous` tells which project's window to tell when nothing is selected. */
export function sendSelection(
  selection: Array<Sheet | SheetObject>,
  previous: Array<Sheet | SheetObject>,
): void {
  const projectOf = (item: Sheet | SheetObject) =>
    isSheetObject(item) ? item.sheet.project : item.project
  const [first] = selection.length > 0 ? selection : previous
  if (!first) return
  const project = projectOf(first)
  project._remoteSync.sendPreviewSelection(
    selection.filter((item) => projectOf(item) === project),
  )
}
