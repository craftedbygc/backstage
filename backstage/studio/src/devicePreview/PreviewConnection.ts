import {Atom, val} from '@unseenco/backstage/dataverse'
import type {Studio} from '@unseenco/backstage/studio/Studio'

/**
 * Which window, if any, is this window's device preview. The frame's copy of
 * each project says hello to ours over `RemoteSync`, which then sends it our
 * state for as long as the preview is connected.
 */
export default class PreviewConnection {
  private readonly _state = new Atom<{open: boolean; tabId?: string}>({
    open: false,
  })
  readonly pointer = this._state.pointer

  constructor(private readonly studio: Studio) {}

  /** Tab id of the frame, once its Studio has started. */
  get tabId(): string | undefined {
    return this._state.get().tabId
  }

  /** The frame is on the page, so it may connect. */
  open(): void {
    this._state.set({open: true})
  }

  /** Returns false when there's no frame it could be. */
  connect(tabId: string): boolean {
    const {open, tabId: current} = this._state.get()
    if (!open) return false
    if (current !== tabId) this._state.set({open, tabId})
    return true
  }

  /** The frame has left the page it was showing, and may load another. */
  disconnect(): void {
    if (this.tabId === undefined) return
    this._state.set({open: this._state.get().open})
    this._stopSync()
  }

  /** The frame is gone. */
  close(): void {
    this._state.set({open: false})
    this._stopSync()
  }

  private _stopSync() {
    for (const project of Object.values(val(this.studio.projectsP))) {
      project._remoteSync.endPreview()
    }
  }
}
