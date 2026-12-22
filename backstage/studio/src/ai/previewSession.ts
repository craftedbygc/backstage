import type {Studio} from '@unseenco/backstage/studio/Studio'
import type {ApplyChangesEnv} from '@unseenco/backstage/studio/store/applyChanges'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {val} from '@unseenco/backstage/dataverse'
import type {
  ObjectAddressKey,
  ProjectId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import get from 'lodash-es/get'
import type {PlannedEdit} from './editTools'
import type {Json} from './props'

export type AiPreviewJson = {
  pending: boolean
  /** One line per edit, destructive ones marked. */
  summary: string
  destructive: boolean
  edits: Array<{
    tool: string
    args: Json
    summary: string
    destructive: boolean
  }>
}

/**
 * The pending preview of AI edits in one Studio. Every edit call joins it, on
 * Studio's preview layer: the person sees the edits and can keep working on
 * them, and applies the preview (one undo step) or discards it. Their own
 * edits are kept either way, also where they touch what the agent changed.
 */
export class AiPreviewSession {
  private _edits: PlannedEdit[] = []
  private readonly _listeners = new Set<() => void>()
  private readonly _env: ApplyChangesEnv

  constructor(private readonly _studio: Studio) {
    this._env = envOf(_studio)
  }

  get hasPending(): boolean {
    return this._edits.length > 0
  }

  get edits(): readonly PlannedEdit[] {
    return this._edits
  }

  /**
   * Adds an edit to the preview. If applying it fails, the preview is left as
   * it was and the error is thrown. Returns false when it changes nothing, and
   * then it isn't added. Edits that take each other back end the preview.
   */
  add(edit: PlannedEdit): boolean {
    const {changed, pending} = this._studio.editPreviewLayer(
      edit.apply,
      this._env,
    )
    if (!changed) return false
    this._edits = pending ? [...this._edits, edit] : []
    this._notify()
    return true
  }

  preview(): AiPreviewJson {
    const destructive = this._edits.some((e) => e.destructive)
    return {
      pending: this.hasPending,
      summary:
        this._edits.length === 0
          ? 'Nothing pending.'
          : this._edits
              .map(
                (e) => `${e.destructive ? '[destructive] ' : ''}${e.summary}`,
              )
              .join('\n'),
      destructive,
      edits: this._edits.map((e) => ({
        tool: e.tool,
        args: e.args,
        summary: e.summary,
        destructive: e.destructive,
      })),
    }
  }

  /** Applies the preview as one undo step. Returns false when nothing was pending. */
  commit(): boolean {
    if (!this.hasPending) return false
    this._studio.commitPreviewLayer()
    this._edits = []
    this._notify()
    return true
  }

  /**
   * Drops the agent's edits and keeps the person's own. Returns false when
   * nothing was pending.
   */
  discard(): boolean {
    if (!this.hasPending) return false
    this._studio.discardPreviewLayer()
    this._edits = []
    this._notify()
    return true
  }

  /** Calls `fn` whenever the preview changes. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void {
    this._listeners.add(fn)
    return () => {
      this._listeners.delete(fn)
    }
  }

  private _notify() {
    for (const fn of [...this._listeners]) fn()
  }
}

function envOf(studio: Studio): ApplyChangesEnv {
  const sheetAt = (projectId: string, sheetId: string) => {
    const project = val(studio.projectsP)[projectId as ProjectId]
    const template = project && val(project.sheetTemplatesP)[sheetId]
    return (
      template?.getInstance('default' as SheetInstanceId) ??
      template?.getInstances()[0]
    )
  }
  return {
    playheadOf: (projectId, sheetId) => {
      if (isBackstageLiteStudio()) return undefined
      const sheet = sheetAt(projectId, sheetId)
      const sequence = sheet && getStudioSequence(sheet)
      return sequence?.closestGridPosition(sequence.position)
    },
    defaultOf: (projectId, sheetId, objectKey, path) => {
      const obj = sheetAt(projectId, sheetId)?.getObject(
        objectKey as ObjectAddressKey,
      )
      return get(obj?.template.getDefaultValues().getValue(), path)
    },
  }
}

const sessions = new WeakMap<Studio, AiPreviewSession>()

/** The preview session of a Studio; one pending preview per Studio. */
export function getAiPreviewSession(studio: Studio): AiPreviewSession {
  let s = sessions.get(studio)
  if (!s) {
    s = new AiPreviewSession(studio)
    sessions.set(studio, s)
  }
  return s
}
