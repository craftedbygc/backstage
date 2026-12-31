import {setDevServerOption} from '@unseenco/backstage/studio/devServer/devServerClient'
import {setRemoteVersionsOption} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {setCodeEasePresets} from '@unseenco/backstage/studio/easing/easePresets'
import {
  setCodeSetting,
  startSettings,
} from '@unseenco/backstage/studio/settings/settingsStore'
import Scrub from '@unseenco/backstage/studio/Scrub'
import type {StudioHistoricState} from '@unseenco/backstage/studio/store/types/historic'
import UI from '@unseenco/backstage/studio/UI/UI'
import type {Pointer, Ticker} from '@unseenco/backstage/dataverse'
import {
  Atom,
  PointerProxy,
  pointerToPrism,
  prism,
} from '@unseenco/backstage/dataverse'
import type {
  CommitOrDiscard,
  ITransactionPrivateApi,
  TransactionOptions,
} from './StudioStore/StudioStore'
import StudioStore from './StudioStore/StudioStore'
import type {ApplyChangesEnv} from './store/applyChanges'
import type {IExtension, IStudio} from './BackstageStudio'
import BackstageStudio from './BackstageStudio'
import {nanoid} from 'nanoid/non-secure'
import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {CoreBits} from '@unseenco/backstage/CoreBundle'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {IProject, ISheet} from '@unseenco/backstage'
import {
  canSaveStudioState,
  isPreviewWindow,
  isRemoteEditorWindow,
} from './remoteEditor'
import PaneManager from './PaneManager'
import PreviewConnection from './devicePreview/PreviewConnection'
import {
  isDetailsOnly,
  setStudioLayout,
} from '@unseenco/backstage/studio/utils/studioLayout'
import {setTourOnFirstVisit} from './tour/tourState'
import {hidePageScrollbar} from './devicePreview/hidePageScrollbar'
import type * as _coreExports from '@unseenco/backstage/coreExports'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {Deferred} from '@unseenco/backstage-shared/utils/defer'
import {defer} from '@unseenco/backstage-shared/utils/defer'
import {blobsEqual} from '@unseenco/backstage-shared/utils/blobsEqual'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {
  SheetAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import shallowEqual from 'shallowequal'
import {createStore, migrateTheatreIdbStoreIfNeeded} from './IDBStorage'
import {validatePropEditors} from './propEditors/custom/propEditorRegistry'
import {
  getAllPossibleAssetIDs,
  isDirectAssetUrl,
} from '@unseenco/backstage-shared/utils/assets'
import {notify} from './notify'
import {installStudioGlobalErrorNotificationListeners} from '@unseenco/backstage-shared/notify'
import type {RafDriverPrivateAPI} from '@unseenco/backstage/rafDrivers'
import {
  syncAllStudioPreviewVariants,
  syncStudioPreviewVariant,
  resyncStudioPreviewVariants,
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {STUDIO_PROJECT_ID} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {val} from '@unseenco/backstage/dataverse'
import {resolveSequenceEditorSheet} from '@unseenco/backstage/studio/selectors'
import {setStudioAccentHex} from '@unseenco/backstage/studio/styles/tokens'
import {setCodeTheme} from '@unseenco/backstage/studio/settings/studioTheme'
import {
  isBackstageLiteStudioLocked,
  setRuntimeStudioMode,
} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const DEFAULT_PERSISTENCE_KEY = 'backstage-0.4'

export type CoreExports = typeof _coreExports

const STUDIO_NOT_INITIALIZED_MESSAGE = `You seem to have imported '@unseenco/backstage/studio' but haven't initialized it. You can initialize the studio by:
\`\`\`
import studio from '@unseenco/backstage/studio'
studio.initialize()
\`\`\`

* If you didn't mean to import '@unseenco/backstage/studio', this means that your bundler is not tree-shaking it. This is most likely a bundler misconfiguration.

* If you meant to import '@unseenco/backstage/studio' without showing its UI, you can do that by running:

\`\`\`
import studio from '@unseenco/backstage/studio'
studio.initialize()
studio.ui.hide()
\`\`\`
`

const STUDIO_INITIALIZED_LATE_MSG = `You seem to have imported '@unseenco/backstage/studio' but called \`studio.initialize()\` after some delay.
Backstage.js projects remain in pending mode (won't play their sequences) until the studio is initialized, so you should place the \`studio.initialize()\` line right after the import line:

\`\`\`
import studio from '@unseenco/backstage/studio'
// ... and other imports

studio.initialize()
\`\`\`
`

export class Studio {
  readonly ui: UI
  // this._uiInitDeferred.promise will resolve once this._ui is set

  readonly publicApi: IStudio
  readonly address: {studioId: string}
  readonly _projectsProxy: PointerProxy<Record<ProjectId, Project>> =
    new PointerProxy(new Atom({}).pointer)

  readonly projectsP: Pointer<Record<ProjectId, Project>> =
    this._projectsProxy.pointer

  private readonly _store = new StudioStore()

  /** The device preview: a frame of this page that Studio here drives. */
  readonly preview = new PreviewConnection(this)
  private _corePrivateApi: CoreBits['privateAPI'] | undefined

  private readonly _cache = new SimpleCache()
  readonly paneManager: PaneManager

  /**
   * An atom holding the exports of '\@unseenco/backstage'. Will be undefined if '\@unseenco/backstage' is never imported
   */
  private _coreAtom = new Atom<{core?: CoreExports}>({})

  /**
   * A Deferred that will resolve once studio is initialized (and its state is read from storage)
   */
  private readonly _initializedDeferred: Deferred<void> = defer()
  /**
   * Tracks whether studio.initialize() is called.
   */
  private _initializeFnCalled = false
  /**
   * Will be set to true if studio.initialize() isn't called after 100ms.
   */
  private _didWarnAboutNotInitializing = false

  /**
   * This will be set as soon as `@unseenco/backstage` registers itself on `@unseenco/backstage/studio`
   */
  private _coreBits: CoreBits | undefined

  get ticker(): Ticker {
    if (!this._rafDriver) {
      throw new Error(
        '`studio.ticker` was read before studio.initialize() was called.',
      )
    }
    return this._rafDriver.ticker
  }

  private _rafDriver: RafDriverPrivateAPI | undefined

  get atomP() {
    return this._store.atomP
  }

  constructor() {
    this.address = {studioId: nanoid(10)}
    this.publicApi = new BackstageStudio(this)

    this.ui = new UI(this)

    this._attachToIncomingProjects()
    this.paneManager = new PaneManager(this)

    // check whether studio.initialize() is called, but only if we're in the browser
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        if (!this._initializeFnCalled) {
          console.error(STUDIO_NOT_INITIALIZED_MESSAGE)
          this._didWarnAboutNotInitializing = true
        }
      }, 100)
    }
  }

  async initialize(opts?: Parameters<IStudio['initialize']>[0]) {
    if (!this._coreBits) {
      throw new Error(
        `You seem to have imported \`@unseenco/backstage/studio\` without importing \`@unseenco/backstage\`. Make sure to include an import of \`@unseenco/backstage\` before calling \`studio.initializer()\`.`,
      )
    }

    if (this._initializeFnCalled) {
      return this._initializedDeferred.promise
    }

    if (opts?.accentHex !== undefined) {
      setStudioAccentHex(opts.accentHex)
      setCodeSetting('accentHex', opts.accentHex)
    }

    if (opts?.theme !== undefined) setCodeTheme(opts.theme)

    if (opts?.collapseOutlineFolders !== undefined) {
      setCodeSetting('collapseOutlineFolders', opts.collapseOutlineFolders)
    }

    if (!isBackstageLiteStudioLocked() && opts?.easePresets !== undefined) {
      setCodeEasePresets(opts.easePresets)
    }

    if (opts?.devServer !== undefined) {
      setDevServerOption(opts.devServer)
    }

    if (opts?.remoteVersions !== undefined) {
      setRemoteVersionsOption(opts.remoteVersions)
    }

    if (opts?.mode === 'full' && isBackstageLiteStudioLocked()) {
      console.warn(
        `@unseenco/backstage/studio-lite always runs in lite mode; ignoring \`{ mode: 'full' }\`.`,
      )
    }

    setStudioLayout(opts?.layout, opts?.paneAnchor)
    const studioMode =
      isBackstageLiteStudioLocked() ||
      opts?.mode === 'lite' ||
      // Its visitors can't make keyframes.
      isDetailsOnly()
        ? 'lite'
        : 'full'
    setRuntimeStudioMode(studioMode)

    this._initializeFnCalled = true
    installStudioGlobalErrorNotificationListeners()

    if (this._didWarnAboutNotInitializing) {
      console.warn(STUDIO_INITIALIZED_LATE_MSG)
    }

    const storeOpts: {
      persistenceKey: string
      usePersistentStorage: boolean
    } = {
      persistenceKey: DEFAULT_PERSISTENCE_KEY,
      usePersistentStorage: true,
    }

    if (typeof opts?.persistenceKey === 'string') {
      storeOpts.persistenceKey = opts.persistenceKey
    }

    if (opts?.usePersistentStorage === false || typeof window === 'undefined') {
      storeOpts.usePersistentStorage = false
    }

    // Without storage it would be offered on every load.
    setTourOnFirstVisit(opts?.tour !== false && storeOpts.usePersistentStorage)

    if (opts?.rafDriver) {
      if (opts.rafDriver.type !== 'Backstage_RafDriver_PublicAPI') {
        throw new Error(
          'parameter `rafDriver` in `studio.initialize({rafDriver})` must be either be undefined, or the return type of core.createRafDriver()',
        )
      }

      const rafDriverPrivateApi = this._coreBits.privateAPI(opts.rafDriver)
      if (!rafDriverPrivateApi) {
        // TODO - need to educate the user about this edge case
        throw new Error(
          'parameter `rafDriver` in `studio.initialize({rafDriver})` seems to come from a different version of `@unseenco/backstage` than the version that is attached to `@unseenco/backstage/studio`',
        )
      }
      this._rafDriver = rafDriverPrivateApi
    } else {
      this._rafDriver = this._coreBits.getCoreRafDriver()
    }

    try {
      await this._store.initialize({
        ...storeOpts,
        canSave: canSaveStudioState,
      })
      if (studioMode === 'lite') {
        this._store
          .tempTransaction(({drafts, stateEditors}) => {
            drafts.ephemeral.studioMode = 'lite'
            stateEditors.studio.ahistoric.setPinSequenceEditor(false)
          })
          .commit()
      }
    } catch (e) {
      this._initializedDeferred.reject(e)
      return
    }

    startSettings()

    // The main window hides Studio UI when opening a remote editor popup, and
    // that visibility state is persisted to localStorage. The remote editor
    // window loads the same persistence key, so force Studio visible here.
    if (isRemoteEditorWindow()) {
      this.ui.restore()
    }

    // It loads the editor's saved state, but never shows Studio.
    if (isPreviewWindow()) {
      this.ui.hide()
      hidePageScrollbar()
    }

    syncAllStudioPreviewVariants(this)

    if (process.env.NODE_ENV !== 'test' && typeof window !== 'undefined') {
      await this.ui.ready
    }

    this._initializedDeferred.resolve()

    if (process.env.NODE_ENV !== 'test') {
      this.ui.render()
    }
  }

  get initialized(): Promise<void> {
    return this._initializedDeferred.promise
  }

  _attachToIncomingProjects() {
    const projectsD = pointerToPrism(this.projectsP)

    const attachToProjects = (projects: Record<string, Project>) => {
      for (const project of Object.values(projects)) {
        if (!project.isAttachedToStudio) {
          project.attachToStudio(this)
        }
      }
      syncAllStudioPreviewVariants(this)
    }
    projectsD.onStale(() => {
      attachToProjects(projectsD.getValue())
    })
    attachToProjects(projectsD.getValue())
  }

  /**
   * Called by a project for each sheet it creates, as one created after Studio
   * attached misses the sync above.
   */
  syncPreviewVariant(sheet: Sheet) {
    syncStudioPreviewVariant(this, sheet)
  }

  /** Saves Studio's state now, for a window that is about to load it. */
  saveState() {
    this._store.save()
  }

  /** Takes over what a remote editor changed about Studio, once it closes. */
  loadStateOfClosedEditor() {
    this._store.loadSavedStudioState()
    syncAllStudioPreviewVariants(this)
  }

  /** The variant Studio shows for a sheet. */
  getShownVariant(address: WithoutSheetInstance<SheetAddress>) {
    return getStudioActiveSequenceVariant(address)
  }

  /** Shows a variant because another window of the page does. */
  showVariant(
    address: WithoutSheetInstance<SheetAddress>,
    variant: SequenceVariantId,
    opts?: Pick<TransactionOptions, 'withoutUndoStep'>,
  ) {
    setStudioActiveSequenceVariant(address, variant, undefined, opts)
  }

  /** Calls `fn` with the sheet the sequencer shows, now and when it changes. */
  onSequencerSheetChange(fn: (sheet: Sheet | undefined) => void): VoidFn {
    return prism(() =>
      resolveSequenceEditorSheet({fallbackToProjectSheet: true}),
    ).onChange(this.ticker, fn, true)
  }

  setCoreBits(coreBits: CoreBits) {
    this._coreBits = coreBits
    this._corePrivateApi = coreBits.privateAPI
    this._coreAtom.setByPointer((p) => p.core, coreBits.coreExports)
    this._setProjectsP(coreBits.projectsP)
  }

  private _setProjectsP(projectsP: Pointer<Record<ProjectId, Project>>) {
    this._projectsProxy.setPointer(projectsP)
  }

  scrub() {
    return new Scrub(this)
  }

  tempTransaction(
    fn: (api: ITransactionPrivateApi) => void,
    opts?: TransactionOptions,
  ): CommitOrDiscard {
    return this._store.tempTransaction(fn, opts)
  }

  /** See {@link StudioStore.editPreviewLayer}. */
  editPreviewLayer(
    fn: (api: ITransactionPrivateApi) => void,
    env?: ApplyChangesEnv,
  ): {changed: boolean; pending: boolean} {
    return this._store.editPreviewLayer(fn, env)
  }

  commitPreviewLayer(): void {
    this._store.commitPreviewLayer()
  }

  discardPreviewLayer(): void {
    this._store.discardPreviewLayer()
  }

  transaction(
    fn: (api: ITransactionPrivateApi) => void,
    opts?: TransactionOptions,
  ): void {
    return this.tempTransaction(fn, opts).commit()
  }

  __dev_startHistoryFromScratch(newHistoricPart: StudioHistoricState) {
    return this._store.__dev_startHistoryFromScratch(newHistoricPart)
  }

  get corePrivateAPI() {
    return this._corePrivateApi
  }

  get core() {
    return this._coreAtom.get().core
  }

  get coreP() {
    return this._coreAtom.pointer.core
  }

  extend(extension: IExtension, opts?: {reconfigure?: boolean}): VoidFn {
    if (!extension || typeof extension !== 'object') {
      throw new Error(`Extensions must be JS objects`)
    }

    if (typeof extension.id !== 'string') {
      throw new Error(`extension.id must be a string`)
    }

    const reconfigure = opts?.reconfigure === true

    const extensionId = extension.id

    const prevExtension =
      this._store.getState().ephemeral.extensions.byId[extensionId]
    if (prevExtension) {
      if (reconfigure) {
      } else {
        if (
          extension === prevExtension ||
          shallowEqual(extension, prevExtension)
        ) {
          // probably running studio.extend() several times because of hot reload.
          // as long as it's the same extension, we can safely ignore.
          return () => this._removeExtension(prevExtension)
        }
        throw new Error(
          `Extension id "${extension.id}" is already defined. If you mean to re-configure the extension, do it like this: studio.extend(extension, {reconfigure: true})})`,
        )
      }
    }

    validatePropEditors(
      extension,
      this._store.getState().ephemeral.extensions.byId,
    )

    this.transaction(({drafts}) => {
      drafts.ephemeral.extensions.byId[extension.id] = extension

      const allPaneClasses = drafts.ephemeral.extensions.paneClasses

      if (reconfigure && prevExtension) {
        // remove all pane classes that were set by the previous version of the extension
        prevExtension.panes?.forEach((classDefinition) => {
          delete allPaneClasses[classDefinition.class]
        })
      }

      // if the extension defines pane classes, add them to the list of all pane classes
      extension.panes?.forEach((classDefinition) => {
        if (typeof classDefinition.class !== 'string') {
          throw new Error(`pane.class must be a string`)
        }

        if (classDefinition.class.length < 3) {
          throw new Error(
            `pane.class should be a string with 3 or more characters`,
          )
        }

        const existing = allPaneClasses[classDefinition.class]
        if (existing) {
          if (reconfigure && existing.extensionId === extension.id) {
            // well this should never happen because we already deleted the pane class above
            console.warn(
              `Pane class "${classDefinition.class}" already exists. This is a bug in Backstage.js. Please report it at https://github.com/craftedbygc/backstage/issues/new`,
            )
          } else {
            throw new Error(
              `Pane class "${classDefinition.class}" already exists and is supplied by extension "${existing.extensionId}"`,
            )
          }
        }

        allPaneClasses[classDefinition.class] = {
          extensionId: extension.id,
          classDefinition: classDefinition,
        }
      })
    })

    return () => this._removeExtension(extension)
  }

  /** Does nothing if the extension was since removed or reconfigured. */
  private _removeExtension(extension: IExtension) {
    const {byId} = this._store.getState().ephemeral.extensions
    if (byId[extension.id] !== extension) return
    this.transaction(({drafts}) => {
      const {extensions} = drafts.ephemeral
      delete extensions.byId[extension.id]
      for (const {class: paneClass} of extension.panes ?? []) {
        delete extensions.paneClasses[paneClass]
      }
    })
  }

  getStudioProject(core: CoreExports): IProject {
    return this._cache.get('getStudioProject', () =>
      core.getProject(STUDIO_PROJECT_ID),
    )
  }

  getExtensionSheet(extensionId: string, core: CoreExports): ISheet {
    return this._cache.get('extensionSheet-' + extensionId, () =>
      this.getStudioProject(core)!.sheet('Extension ' + extensionId),
    )
  }

  undo() {
    this._store.undo()
    resyncStudioPreviewVariants(this)
  }

  redo() {
    this._store.redo()
    resyncStudioPreviewVariants(this)
  }

  /** {@link StudioStore.createSnapshot} */
  createSnapshot(projectId: string): OnDiskState {
    return this._store.createSnapshot(projectId as ProjectId)
  }

  createContentOfSaveFile(projectId: string): OnDiskState {
    return this._store.createContentOfSaveFile(projectId as ProjectId)
  }

  /** A function that returns a promise to an object containing asset storage methods for a project to be used by studio. */
  async createAssetStorage(project: Project, baseUrl?: string) {
    // in SSR we bail out and return a dummy asset manager
    if (typeof window === 'undefined') {
      return {
        getAssetUrl: () => '',
        createAsset: () => Promise.resolve(null),
      }
    }

    // Check for support.
    if (!('indexedDB' in window)) {
      if (process.env.NODE_ENV !== 'test')
        console.log("This browser doesn't support IndexedDB.")

      return {
        getAssetUrl: (assetId: string) => {
          throw new Error(
            `IndexedDB is required by the default asset manager, but it's not supported by this browser. To use assets, please provide your own asset manager to the project config.`,
          )
        },
        createAsset: (asset: Blob) => {
          throw new Error(
            `IndexedDB is required by the default asset manager, but it's not supported by this browser. To use assets, please provide your own asset manager to the project config.`,
          )
        },
      }
    }

    await migrateTheatreIdbStoreIfNeeded(`${project.address.projectId}-assets`)
    const idb = createStore(`${project.address.projectId}-assets`)

    const resolvedBaseUrl = baseUrl ?? project.config.assets?.baseUrl

    // get all possible asset ids referenced by either static props or keyframes
    const possibleAssetIDs = getAllPossibleAssetIDs(project)

    // Clean up assets not referenced by the project. We can only do this at the start because otherwise
    // we'd break undo/redo.
    const idbKeys = await idb.keys<string>()
    await Promise.all(
      idbKeys.map(async (key) => {
        if (!possibleAssetIDs.includes(key)) {
          await idb.del(key)
        }
      }),
    )

    // Clean up idb entries that also exist on disk (when a baseUrl is configured).
    if (resolvedBaseUrl) {
      const normalizedBaseUrl = resolvedBaseUrl.replace(/\/$/, '')
      const remainingIdbKeys = await idb.keys<string>()

      await Promise.all(
        remainingIdbKeys.map(async (key) => {
          const assetUrl = `${normalizedBaseUrl}/${key}`

          try {
            const response = await fetch(assetUrl, {method: 'HEAD'})
            if (response.ok) {
              await idb.del(key)
            }
          } catch (e) {
            notify.error(
              'Failed to access assets',
              `Failed to access assets at ${resolvedBaseUrl}. This is likely due to a CORS issue.`,
            )
          }
        }),
      )
    }

    // A map for caching the assets outside of the db. We also need this to be able to retrieve idb asset urls synchronously.
    const assetsMap = new Map(await idb.entries<string, Blob>())

    // A map for caching the object urls created from idb assets.
    const urlCache = new Map<Blob, string>()

    /** Gets idb aset url from asset blob */
    const getUrlForAsset = (asset: Blob) => {
      if (urlCache.has(asset)) {
        return urlCache.get(asset)!
      } else {
        const url = URL.createObjectURL(asset)
        urlCache.set(asset, url)
        return url
      }
    }

    /** Gets idb asset url from id */
    const getUrlForId = (assetId: string) => {
      const asset = assetsMap.get(assetId)
      if (!asset) {
        throw new Error(`Asset with id ${assetId} not found`)
      }
      return getUrlForAsset(asset)
    }

    return {
      getAssetUrl: (assetId: string) => {
        if (assetsMap.has(assetId)) {
          return getUrlForId(assetId)
        }
        if (isDirectAssetUrl(assetId)) {
          return assetId
        }
        return resolvedBaseUrl
          ? `${resolvedBaseUrl.replace(/\/$/, '')}/${assetId}`
          : ''
      },
      createAsset: async (asset: File) => {
        const existingIDs = getAllPossibleAssetIDs(project)

        let sameSame = false

        if (existingIDs.includes(asset.name)) {
          let existingAsset: Blob | undefined
          try {
            existingAsset =
              assetsMap.get(asset.name) ??
              (resolvedBaseUrl
                ? await fetch(
                    `${resolvedBaseUrl.replace(/\/$/, '')}/${asset.name}`,
                  ).then((r) => (r.ok ? r.blob() : undefined))
                : undefined)
          } catch (e) {
            notify.error(
              'Failed to access assets',
              `Failed to access assets at ${
                project.config.assets?.baseUrl ?? '/'
              }. This is likely due to a CORS issue.`,
            )

            return Promise.resolve(null)
          }

          if (existingAsset) {
            sameSame = await blobsEqual(asset, existingAsset)

            // if same same, we do nothing
            if (sameSame) {
              return asset.name
              // if different, we ask the user to pls rename
            } else {
              /** Initiates rename using a dialog. Returns a boolean indicating if the rename was succesful. */
              const renameAsset = (text: string): boolean => {
                const newAssetName = prompt(text, asset.name)

                if (newAssetName === null) {
                  // asset creation canceled
                  return false
                } else if (newAssetName === '') {
                  return renameAsset(
                    'Asset name cannot be empty. Please choose a different file name for this asset.',
                  )
                } else if (existingIDs.includes(newAssetName)) {
                  console.log(existingIDs)
                  return renameAsset(
                    'An asset with this name already exists. Please choose a different file name for this asset.',
                  )
                }

                // rename asset
                asset = new File([asset], newAssetName, {type: asset.type})
                return true
              }

              // rename asset returns false if the user cancels the rename
              const success = renameAsset(
                'An asset with this name already exists. Please choose a different file name for this asset.',
              )

              if (!success) {
                return null
              }
            }
          }
        }

        assetsMap.set(asset.name, asset)
        await idb.set(asset.name, asset)
        return asset.name
      },
    }
  }

  clearPersistentStorage(persistenceKey = DEFAULT_PERSISTENCE_KEY) {
    this._store.clearPersistentStorage(persistenceKey)
  }

  clearStudioPersistentStorage(persistenceKey = DEFAULT_PERSISTENCE_KEY) {
    this._store.clearStudioPersistentStorage(persistenceKey)
  }

  async clearProjectPersistentStorage(
    persistenceKey = DEFAULT_PERSISTENCE_KEY,
  ): Promise<void> {
    this._store.clearProjectPersistentStorage(persistenceKey)

    const projects = val(this.projectsP)
    await Promise.all(
      Object.values(projects).map((project) =>
        project.reinitializeStateFromConfig(),
      ),
    )
  }
}
