import type {Studio} from '@unseenco/backstage/studio/Studio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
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
 * The pending preview of AI edits in one Studio. Every edit call joins it:
 * the session keeps the list of planned edits, discards its temp transaction
 * and replays the whole list in a new one. The person applies the preview
 * (one undo step) or discards it.
 */
export class AiPreviewSession {
  private _edits: PlannedEdit[] = []
  private _temp: CommitOrDiscard | undefined
  private readonly _listeners = new Set<() => void>()

  constructor(private readonly _studio: Studio) {}

  get hasPending(): boolean {
    return this._edits.length > 0
  }

  get edits(): readonly PlannedEdit[] {
    return this._edits
  }

  /**
   * Adds an edit to the preview. If replaying fails, the preview is left as
   * it was and the error is thrown.
   */
  add(edit: PlannedEdit): void {
    this._replay([...this._edits, edit])
    this._notify()
  }

  private _runInTemp(edits: PlannedEdit[]): CommitOrDiscard {
    return this._studio.tempTransaction((api) => {
      for (const e of edits) e.apply(api)
    })
  }

  private _replay(edits: PlannedEdit[]): void {
    const previous = this._edits
    this._temp?.discard()
    this._temp = undefined
    try {
      this._temp = edits.length > 0 ? this._runInTemp(edits) : undefined
      this._edits = edits
    } catch (err) {
      this._temp = previous.length > 0 ? this._runInTemp(previous) : undefined
      this._edits = previous
      throw err
    }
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
    if (!this._temp) return false
    this._temp.commit()
    this._temp = undefined
    this._edits = []
    this._notify()
    return true
  }

  /** Drops the preview. Returns false when nothing was pending. */
  discard(): boolean {
    if (!this._temp && this._edits.length === 0) return false
    this._temp?.discard()
    this._temp = undefined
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
