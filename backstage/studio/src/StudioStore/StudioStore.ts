import type {FullStudioState} from '@unseenco/backstage/studio/store'
import {
  _commitPreviewLayer,
  _discardPreviewLayer,
  _editPreviewLayer,
  studioActions,
  studioReducer,
  tempActionGroup,
} from '@unseenco/backstage/studio/store'
import type {ApplyChangesEnv} from '@unseenco/backstage/studio/store/applyChanges'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {setDrafts__onlyMeantToBeCalledByTransaction} from '@unseenco/backstage/studio/store/stateEditors'
import type {
  StudioAhistoricState,
  StudioEphemeralState,
  StudioHistoricState,
} from '@unseenco/backstage/studio/store/types'
import type {Deferred} from '@unseenco/backstage-shared/utils/defer'
import {defer} from '@unseenco/backstage-shared/utils/defer'
import atomFromReduxStore from '@unseenco/backstage/studio/utils/redux/atomFromReduxStore'
import configureStore from '@unseenco/backstage/studio/utils/redux/configureStore'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import type {Atom, Pointer} from '@unseenco/backstage/dataverse'
import type {Draft} from 'immer'
import type {original} from 'immer'
import {createDraft, finishDraft} from 'immer'
import type {Store} from 'redux'
import {
  clearPersistentStorage,
  clearProjectPersistentStorage,
  clearStudioPersistentStorage,
  persistStateOfStudio,
} from './persistStateOfStudio'
import type {StudioPersistence} from './persistStateOfStudio'
import {
  resetProjectFieldsInPersistentState,
  resetStudioFieldsInPersistentState,
} from './resetPersistentState'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {rememberStateContent} from '@unseenco/backstage-shared/utils/projectStateContentHash'
import {generateDiskStateRevision} from './generateDiskStateRevision'
import {
  createTransientPropPathsLookup,
  stripTransientPropsFromOnDiskState,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
  createObjectPropConfigLookup,
  stripDefaultPropValuesFromOnDiskState,
} from '@unseenco/backstage-shared/utils/defaultPropValues'
import {createSharedLinkLookup} from '@unseenco/backstage-shared/utils/sharedObjects'

import createTransactionPrivateApi from './createTransactionPrivateApi'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

export type Drafts = {
  historic: Draft<StudioHistoricState>
  ahistoric: Draft<StudioAhistoricState>
  ephemeral: Draft<StudioEphemeralState>
}

export interface ITransactionPrivateApi {
  set<T>(pointer: Pointer<T>, value: T): void
  unset<T>(pointer: Pointer<T>): void
  drafts: Drafts
  stateEditors: IStateEditors
  /** What a draft was before this transaction changed it. */
  original: typeof original
}

export type CommitOrDiscard = {
  commit: VoidFn
  discard: VoidFn
}

export type TransactionOptions = {
  undoable?: boolean
  /**
   * For replacing a project's whole state (loading a file, say): applies to the
   * person's own state, with a pending preview of agent edits put back on top.
   * Without it, an edit applies to what the preview shows as well.
   */
  beneathPreview?: boolean
  /**
   * For what Studio does by itself: changes the state without adding an undo
   * step, so undo doesn't take the person back to a state they never chose.
   */
  withoutUndoStep?: boolean
}

/** Makes `target` equal `source`, except for its projects. */
function replaceStudioFields(target: object, source: object): void {
  const fields = target as Record<string, unknown>
  for (const key of Object.keys(fields)) {
    if (key !== 'coreByProject' && !(key in source)) delete fields[key]
  }
  Object.assign(fields, source)
}

export default class StudioStore {
  private readonly _reduxStore: Store<FullStudioState>
  private readonly _atom: Atom<FullStudioState>
  readonly atomP: Pointer<FullStudioState>
  private _persistence: StudioPersistence | undefined

  constructor() {
    this._reduxStore = configureStore({
      rootReducer: studioReducer,
      devtoolsOptions: {name: 'Backstage.js Studio'},
    })
    this._atom = atomFromReduxStore(this._reduxStore)
    this.atomP = this._atom.pointer
  }

  initialize(opts: {
    persistenceKey: string
    usePersistentStorage: boolean
    canSave?: () => boolean
  }): Promise<void> {
    const d: Deferred<void> = defer<void>()
    if (opts.usePersistentStorage === true) {
      this._persistence = persistStateOfStudio(
        this._reduxStore,
        () => {
          this.tempTransaction(({drafts}) => {
            drafts.ephemeral.initialised = true
          }).commit()
          d.resolve()
        },
        opts.persistenceKey,
        opts.canSave,
      )
    } else {
      this.tempTransaction(({drafts}) => {
        drafts.ephemeral.initialised = true
      }).commit()

      d.resolve()
    }
    return d.promise
  }

  /** Saves now instead of after the usual delay. */
  save(): void {
    this._persistence?.save()
  }

  /**
   * Takes over the layout, settings and other Studio state that another window
   * saved. Leaves the projects alone: `RemoteSync` keeps those in step.
   */
  loadSavedStudioState(): void {
    const saved = this._persistence?.readSavedStudioState()
    if (!saved?.historic?.innerState || !saved.ahistoric) return

    this.tempTransaction(({drafts}) => {
      replaceStudioFields(drafts.historic, saved.historic.innerState)
      replaceStudioFields(drafts.ahistoric, saved.ahistoric)
    }).commit()
  }

  getState(): FullStudioState {
    return this._reduxStore.getState()
  }

  clearPersistentStorage(persistenceKey: string): FullStudioState {
    clearPersistentStorage(this._reduxStore, persistenceKey)
    return this.getState()
  }

  clearStudioPersistentStorage(persistenceKey: string): FullStudioState {
    clearStudioPersistentStorage(this._reduxStore, persistenceKey)
    const resetState = resetStudioFieldsInPersistentState(
      this.getState().$persistent,
    )
    this._reduxStore.dispatch(studioActions.replacePersistentState(resetState))
    return this.getState()
  }

  clearProjectPersistentStorage(persistenceKey: string): FullStudioState {
    clearProjectPersistentStorage(this._reduxStore, persistenceKey)
    const resetState = resetProjectFieldsInPersistentState(
      this.getState().$persistent,
    )
    this._reduxStore.dispatch(studioActions.replacePersistentState(resetState))
    return this.getState()
  }

  /**
   * This method causes the store to start the history from scratch. This is useful
   * for testing and development where you want to explicitly provide a state to the
   * store.
   */
  __dev_startHistoryFromScratch(newHistoricPart: StudioHistoricState) {
    this._reduxStore.dispatch(
      studioActions.historic.startHistoryFromScratch(
        studioActions.reduceParts((s) => ({...s, historic: newHistoricPart})),
      ),
    )
  }

  /** `fn` as an action, and the error it threw when the action last ran. */
  private _actionFor(
    fn: (api: ITransactionPrivateApi) => void,
    opts?: TransactionOptions,
  ) {
    let errorDuringTransaction: Error | undefined = undefined

    return {
      getError: () => errorDuringTransaction,
      action: studioActions.reduceParts((wholeState) => {
        const drafts = {
          historic: createDraft(wholeState.historic),
          ahistoric: createDraft(wholeState.ahistoric),
          ephemeral: createDraft(wholeState.ephemeral),
        }

        let running = true

        let ensureRunning = () => {
          if (!running) {
            throw new Error(
              `You seem to have called the transaction api after studio.transaction() has finished running`,
            )
          }
        }

        const stateEditors = setDrafts__onlyMeantToBeCalledByTransaction(drafts)

        const api: ITransactionPrivateApi = createTransactionPrivateApi(
          ensureRunning,
          stateEditors,
          drafts,
          opts,
        )

        try {
          fn(api)
          running = false
          return {
            historic: finishDraft(drafts.historic),
            ahistoric: finishDraft(drafts.ahistoric),
            ephemeral: finishDraft(drafts.ephemeral),
          }
        } catch (err: unknown) {
          errorDuringTransaction = err as Error
          return wholeState
        } finally {
          setDrafts__onlyMeantToBeCalledByTransaction(undefined)
        }
      }),
    }
  }

  tempTransaction(
    fn: (api: ITransactionPrivateApi) => void,
    opts?: TransactionOptions,
  ): CommitOrDiscard {
    const group = tempActionGroup()
    const {action, getError} = this._actionFor(fn, opts)

    this._reduxStore.dispatch(group.push(action, opts))

    const error = getError()
    if (error) {
      this._reduxStore.dispatch(group.discard())
      throw error
    }

    return {
      commit: () => {
        this._reduxStore.dispatch(group.commit())
      },
      discard: () => {
        this._reduxStore.dispatch(group.discard())
      },
    }
  }

  /**
   * Adds edits to the preview layer: pending edits shown over the person's own
   * state while they keep editing. See `PreviewLayer` in `store/index.ts`.
   *
   * @returns whether the edit changed anything. `pending` is false when the
   * layer, with this edit, shows the person's own state and so is gone.
   */
  editPreviewLayer(
    fn: (api: ITransactionPrivateApi) => void,
    env: ApplyChangesEnv = {},
  ): {changed: boolean; pending: boolean} {
    const before = this._reduxStore.getState().$temps.previewLayer
    const {action, getError} = this._actionFor(fn)
    this._reduxStore.dispatch(_editPreviewLayer({originalAction: action, env}))
    const error = getError()
    if (error) throw error
    const after = this._reduxStore.getState().$temps.previewLayer
    return {changed: after !== before, pending: after !== undefined}
  }

  /** Makes the preview layer permanent, as one undo step. */
  commitPreviewLayer(): void {
    this._reduxStore.dispatch(_commitPreviewLayer())
  }

  /** Drops the preview layer, keeping what the person edited meanwhile. */
  discardPreviewLayer(): void {
    this._reduxStore.dispatch(_discardPreviewLayer())
  }

  undo() {
    this._reduxStore.dispatch(studioActions.historic.undo())
  }

  redo() {
    this._reduxStore.dispatch(studioActions.historic.redo())
  }

  createContentOfSaveFile(projectId: ProjectId): OnDiskState {
    const projectState =
      this._reduxStore.getState().$persistent.historic.innerState.coreByProject[
        projectId
      ]

    if (!projectState) {
      throw new Error(`Project ${projectId} has not been initialized.`)
    }

    const revision = generateDiskStateRevision()

    this.tempTransaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.revisionHistory.add({
        projectId,
        revision,
      })
    }).commit()

    const onDisk = this._stripForDisk(
      projectId,
      this._reduxStore.getState().$persistent.historic.innerState.coreByProject[
        projectId
      ],
    )

    this.tempTransaction(({drafts}) => {
      const ahistoric = (drafts.ahistoric.coreByProject[projectId] ??= {
        ahistoricStuff: '',
      })
      ahistoric.contentHashByRevision = rememberStateContent(
        ahistoric.contentHashByRevision,
        onDisk,
      )
    }).commit()

    return onDisk
  }

  /**
   * What `createContentOfSaveFile()` returns, without adding the new revision
   * to the working state. That state keeps only its latest 50 revisions, so
   * many saves in a row would push out the one its file has, and Studio would
   * then ask which of the two to keep.
   */
  createSnapshot(projectId: ProjectId): OnDiskState {
    const projectState =
      this._reduxStore.getState().$persistent.historic.innerState.coreByProject[
        projectId
      ]
    if (!projectState) {
      throw new Error(`Project ${projectId} has not been initialized.`)
    }
    return this._stripForDisk(projectId, {
      ...projectState,
      revisionHistory: [
        generateDiskStateRevision(),
        ...projectState.revisionHistory,
      ].slice(0, 50),
    })
  }

  /** Leaves out what never goes in a state file: transient props, defaults. */
  private _stripForDisk(projectId: ProjectId, state: OnDiskState): OnDiskState {
    return stripDefaultPropValuesFromOnDiskState(
      stripTransientPropsFromOnDiskState(
        state,
        createTransientPropPathsLookup(projectId),
      ),
      createObjectPropConfigLookup(projectId),
      createSharedLinkLookup(projectId),
    )
  }
}
