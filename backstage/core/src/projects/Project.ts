import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type BackstageProject from '@unseenco/backstage/projects/BackstageProject'
import type {ISheetOptions} from '@unseenco/backstage/projects/BackstageProject'
import {applySheetRuntimeOptions} from '@unseenco/backstage/sheets/applySheetRuntimeOptions'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import SheetTemplate from '@unseenco/backstage/sheets/SheetTemplate'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import type {ProjectAddress} from '@unseenco/backstage-shared/utils/addresses'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {PointerProxy} from '@unseenco/backstage/dataverse'
import {Atom} from '@unseenco/backstage/dataverse'
import initialiseProjectState from './initialiseProjectState'
import projectsSingleton from './projectsSingleton'
import RemoteSync from '@unseenco/backstage/internal/RemoteSync'
import type {ProjectState, ProjectAhistoricState} from './store/storeTypes'
import type {Deferred} from '@unseenco/backstage-shared/utils/defer'
import {defer} from '@unseenco/backstage-shared/utils/defer'
import globals from '@unseenco/backstage-shared/globals'
import type {
  ObjectAddressKey,
  ProjectId,
  SheetId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  ILogger,
  IBackstageLoggerConfig,
  IBackstageLoggingConfig,
} from '@unseenco/backstage-shared/logger'
import type {OutlineNamespaceConfig} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {_coreLogger} from '@unseenco/backstage/_coreLogger'
import type {PathToProp_Encoded} from '@unseenco/backstage-shared/utils/addresses'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {
  isDirectAssetUrl,
  stripImageAssetsFromAhistoricStaticOverrides,
} from '@unseenco/backstage-shared/utils/assets'
import {getNonPersistingPropPathEncodings} from '@unseenco/backstage-shared/propTypes/utils'
import {
  stripTransientPropsFromObjectInSheetState,
  stripSequenceTracksForPathsFromObjectInSheetState,
  stripTransientPathsFromSerializableMap,
  getOrphanedTopLevelPropPathEncodings,
} from '@unseenco/backstage-shared/utils/transientPropPaths'

type ICoreAssetStorage = {
  /** Returns a URL for the provided asset ID */
  getAssetUrl: (assetId: string) => string
}

interface IStudioAssetStorage extends ICoreAssetStorage {
  /** Creates an asset from the provided blob and returns a promise to its ID */
  createAsset: (asset: File) => Promise<string | null>
}

export type IAssetStorageConfig = {
  /**
   * An object containing the core asset storage methods.
   */
  coreAssetStorage: ICoreAssetStorage
}

type IAssetConf = {
  /** The base URL for assets. */
  baseUrl?: string
}

export type Conf = Partial<{
  state: OnDiskState
  assets: IAssetConf
  numberPrecision: number
  experiments: ExperimentsConf
}>

export type ExperimentsConf = Partial<{
  logger: IBackstageLoggerConfig
  logging: IBackstageLoggingConfig
}>

export default class Project {
  readonly pointers: {
    historic: Pointer<ProjectState['historic']>
    ahistoric: Pointer<ProjectState['ahistoric']>
    ephemeral: Pointer<ProjectState['ephemeral']>
  }

  private readonly _pointerProxies: {
    historic: PointerProxy<ProjectState['historic']>
    ahistoric: PointerProxy<ProjectState['ahistoric']>
    ephemeral: PointerProxy<ProjectState['ephemeral']>
  }

  readonly address: ProjectAddress

  private readonly _studioReadyDeferred: Deferred<undefined>
  private readonly _assetStorageReadyDeferred: Deferred<undefined>
  private readonly _readyPromise: Promise<void>

  private _sheetTemplates = new Atom<{
    [sheetId: string]: SheetTemplate | undefined
  }>({})
  sheetTemplatesP = this._sheetTemplates.pointer
  private _studio: Studio | undefined
  private readonly _onDiskStateAtom: Atom<ProjectState>
  assetStorage: IStudioAssetStorage
  /** Not private: `Sheet.createObject()` registers newly-created objects with it. */
  readonly _remoteSync: RemoteSync

  type: 'Backstage_Project' = 'Backstage_Project'
  readonly _logger: ILogger

  constructor(
    id: ProjectId,
    readonly config: Conf = {},
    readonly publicApi: BackstageProject,
  ) {
    this._logger = _coreLogger({logging: {dev: true}}).named('Project', id)
    this._logger.traceDev('creating project')
    this.address = {projectId: id}
    this._remoteSync = new RemoteSync(this)

    const onDiskStateAtom = new Atom<ProjectState>({
      ahistoric: {
        ahistoricStuff: '',
      },
      historic: config.state ?? {
        sheetsById: {},
        definitionVersion: globals.currentProjectStateDefinitionVersion,
        revisionHistory: [],
      },
      ephemeral: {
        loadingState: {
          type: 'loaded',
        },
        lastExportedObject: null,
      },
    })
    this._onDiskStateAtom = onDiskStateAtom

    this._assetStorageReadyDeferred = defer()
    this.assetStorage = {
      getAssetUrl: (assetId: string) =>
        isDirectAssetUrl(assetId)
          ? assetId
          : `${config.assets?.baseUrl}/${assetId}`,

      // Until the asset storage is ready, we'll throw an error when the user tries to use it
      createAsset: () => {
        throw new Error(`Please wait for Project.ready to use assets.`)
      },
    }

    this._pointerProxies = {
      historic: new PointerProxy(onDiskStateAtom.pointer.historic),
      ahistoric: new PointerProxy(onDiskStateAtom.pointer.ahistoric),
      ephemeral: new PointerProxy(onDiskStateAtom.pointer.ephemeral),
    }

    this.pointers = {
      historic: this._pointerProxies.historic.pointer,
      ahistoric: this._pointerProxies.ahistoric.pointer,
      ephemeral: this._pointerProxies.ephemeral.pointer,
    }

    projectsSingleton.add(id, this)

    this._studioReadyDeferred = defer()

    this._readyPromise = Promise.all([
      this._studioReadyDeferred.promise,
      this._assetStorageReadyDeferred.promise,
      // hide the array from the user, i.e. make it Promise<void> instead of Promise<[undefined, undefined]>
    ]).then(() => {})

    if (config.state) {
      setTimeout(() => {
        // The user has provided config.state but in case @unseenco/backstage/studio is loaded,
        // let's give it one tick to attach itself
        if (!this._studio) {
          this._studioReadyDeferred.resolve(undefined)
          this._assetStorageReadyDeferred.resolve(undefined)
          this._logger._trace('ready deferred resolved with no state')
        }
      }, 0)
    } else {
      if (typeof window === 'undefined') {
        if (process.env.NODE_ENV === 'production') {
          console.error(
            `Argument config.state in Backstage.getProject("${id}", config) is empty. ` +
              `You can safely ignore this message if you're developing a Next.js/Remix project in development mode. But if you are shipping to your end-users, ` +
              `then you need to set config.state, ` +
              `otherwise your project's state will be empty and nothing will animate. Learn more at https://backstage.unseen.co/docs/guide/manual/projects#state`,
          )
        }
      } else {
        setTimeout(() => {
          if (!this._studio) {
            throw new Error(
              `Argument config.state in Backstage.getProject("${id}", config) is empty. This is fine ` +
                `while you are using @unseenco/backstage along with @unseenco/backstage/studio. But since @unseenco/backstage/studio ` +
                `is not loaded, the state of project "${id}" will be empty.\n\n` +
                `To fix this, you need to add @unseenco/backstage/studio into the bundle and export ` +
                `the project's state. Learn how to do that at https://backstage.unseen.co/docs/guide/manual/projects#state\n`,
            )
          }
        }, 1000)
      }
    }
  }

  attachToStudio(studio: Studio) {
    if (this._studio) {
      if (this._studio !== studio) {
        throw new Error(
          `Project ${this.address.projectId} is already attached to studio ${this._studio.address.studioId}`,
        )
      } else {
        console.warn(
          `Project ${this.address.projectId} is already attached to studio ${this._studio.address.studioId}`,
        )
        return
      }
    }
    this._studio = studio

    studio.initialized
      .then(async () => {
        await initialiseProjectState(studio, this, this.config.state)

        this._pointerProxies.historic.setPointer(
          studio.atomP.historic.coreByProject[this.address.projectId],
        )
        this._pointerProxies.ahistoric.setPointer(
          studio.atomP.ahistoric.coreByProject[this.address.projectId],
        )
        this._pointerProxies.ephemeral.setPointer(
          studio.atomP.ephemeral.coreByProject[this.address.projectId],
        )

        this._stripImageAssetsFromAhistoricState()

        // asset storage has to be initialized after the pointers are set
        await studio
          .createAssetStorage(this, this.config.assets?.baseUrl)
          .then((assetStorage) => {
            this.assetStorage = assetStorage
            this._assetStorageReadyDeferred.resolve(undefined)
          })

        this._studioReadyDeferred.resolve(undefined)
        this._remoteSync.attachStudio(studio)
        this._flushPendingOutlineNamespaces()
      })
      .catch((err) => {
        console.error(err)
        throw err
      })
  }

  get isAttachedToStudio() {
    return !!this._studio
  }

  get ready() {
    return this._readyPromise
  }

  isReady() {
    return (
      this._studioReadyDeferred.status === 'resolved' &&
      this._assetStorageReadyDeferred.status === 'resolved'
    )
  }

  getOrCreateSheet(
    sheetId: SheetId,
    instanceId: SheetInstanceId = 'default' as SheetInstanceId,
    opts?: ISheetOptions,
  ): Sheet {
    let template = this._sheetTemplates.get()[sheetId]

    if (!template) {
      template = new SheetTemplate(this, sheetId)
      this._sheetTemplates.reduce((s) => ({...s, [sheetId]: template}))
    }

    if (opts?.visible !== undefined) {
      template.setVisibleInOutline(opts.visible)
    }

    const sheet = template.getInstance(instanceId)
    applySheetRuntimeOptions(sheet, opts)
    this._remoteSync.registerSheet(sheet)
    return sheet
  }

  getSheets(): Sheet[] {
    const sheets: Sheet[] = []
    for (const template of Object.values(this._sheetTemplates.get())) {
      if (!template) continue
      sheets.push(...template.getInstances())
    }
    return sheets
  }

  /**
   * Runtime-only: unload one or all instances of a sheet. Persisted state is kept.
   * When `instanceId` is omitted, all loaded instances of `sheetId` are unloaded.
   */
  unloadSheet(sheetId: SheetId, instanceId?: SheetInstanceId): boolean {
    const template = this._sheetTemplates.get()[sheetId]
    if (!template) {
      return false
    }

    const instances = instanceId
      ? template.hasInstance(instanceId)
        ? [template.getInstance(instanceId)]
        : []
      : template.getInstances()

    if (instances.length === 0) {
      return false
    }

    for (const sheet of instances) {
      sheet.unload()
    }
    return true
  }

  unloadSheets(): void {
    for (const sheet of this.getSheets()) {
      sheet.unload()
    }
  }

  /**
   * Called by {@link Sheet.unload} after objects are detached. Removes the
   * instance from its template and drops the template when no instances remain.
   */
  _unloadSheetInstance(sheet: Sheet) {
    const sheetId = sheet.address.sheetId
    const template = this._sheetTemplates.get()[sheetId]
    if (!template || !template.hasInstance(sheet.instanceId)) {
      return
    }

    template.removeInstance(sheet.instanceId)
    const wasRegistered = this._remoteSync.unregisterSheet(sheet)
    const remaining = template.getInstances()

    if (remaining.length === 0) {
      this._sheetTemplates.reduce((state) => {
        const next = {...state}
        delete next[sheetId]
        return next
      })
    } else if (wasRegistered) {
      this._remoteSync.registerSheet(remaining[0]!)
    }
  }

  _commitOutlineNamespaceConfig(
    sheetId: SheetId,
    namespacePathKey: string,
    config: OutlineNamespaceConfig,
  ) {
    this._mutateCoreAhistoric((ahistoric) => {
      ahistoric.sheetsById ??= {}
      ahistoric.sheetsById[sheetId] ??= {staticOverrides: {byObject: {}}}
      const sheetState = ahistoric.sheetsById[sheetId]!
      sheetState.outlineNamespaces ??= {}
      sheetState.outlineNamespaces[namespacePathKey] = {
        ...sheetState.outlineNamespaces[namespacePathKey],
        ...config,
      }
    })
  }

  private _flushPendingOutlineNamespaces() {
    for (const [sheetId, template] of Object.entries(
      this._sheetTemplates.get(),
    )) {
      if (!template) continue
      for (const [namespacePathKey, config] of Object.entries(
        template.getPendingOutlineNamespaces(),
      )) {
        if (!config) continue
        this._commitOutlineNamespaceConfig(
          sheetId as SheetId,
          namespacePathKey,
          config,
        )
      }
    }
  }

  private _mutateCoreAhistoric(fn: (ahistoric: ProjectAhistoricState) => void) {
    if (this._studio) {
      this._studio.transaction(
        ({drafts}) => {
          const projectAhistoric =
            drafts.ahistoric.coreByProject[this.address.projectId]
          // The project's state is created asynchronously after the studio
          // is attached. Until then there is nothing to mutate; callers keep
          // their own pending copy (see `_flushPendingOutlineNamespaces`).
          if (!projectAhistoric) return
          projectAhistoric.sheetsById ??= {}
          fn(projectAhistoric)
        },
        {undoable: false},
      )
    } else {
      this._onDiskStateAtom.reduce((state) => {
        const ahistoric = {...state.ahistoric}
        fn(ahistoric)
        return {...state, ahistoric}
      })
    }
  }

  _stripImageAssetsFromAhistoricState() {
    const strip = (ahistoric: ProjectAhistoricState) => {
      for (const sheetState of Object.values(ahistoric.sheetsById ?? {})) {
        if (!sheetState) continue
        stripImageAssetsFromAhistoricStaticOverrides(
          sheetState.staticOverrides.byObject,
        )
      }
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const ahistoric = drafts.ahistoric.coreByProject[this.address.projectId]
        if (ahistoric) strip(ahistoric)
      })
    } else {
      this._mutateCoreAhistoric(strip)
    }
  }

  _stripNonPersistingPropsFromAhistoric(
    sheetId: SheetId,
    objectKey: ObjectAddressKey,
    config: PropTypeConfig,
  ) {
    const paths = getNonPersistingPropPathEncodings(config)
    if (paths.size === 0) return

    const strip = (ahistoric: ProjectAhistoricState) => {
      const sheetState = ahistoric.sheetsById?.[sheetId]
      if (!sheetState) return

      const staticOverrides = sheetState.staticOverrides.byObject[objectKey]
      if (staticOverrides) {
        sheetState.staticOverrides.byObject[objectKey] =
          stripTransientPathsFromSerializableMap(staticOverrides, paths)
      }
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const ahistoric = drafts.ahistoric.coreByProject[this.address.projectId]
        if (ahistoric) strip(ahistoric)
      })
    } else {
      this._mutateCoreAhistoric(strip)
    }
  }

  _stripNonPersistingPropsFromHistoric(
    sheetId: SheetId,
    objectKey: ObjectAddressKey,
    config: PropTypeConfig,
  ) {
    const paths = getNonPersistingPropPathEncodings(config)
    if (paths.size === 0) return

    const strip = (historic: ProjectState['historic']) => {
      const sheetState = historic.sheetsById[sheetId]
      if (!sheetState) return
      stripTransientPropsFromObjectInSheetState(sheetState, objectKey, paths)
      stripSequenceTracksForPathsFromObjectInSheetState(
        sheetState,
        objectKey,
        paths,
      )
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const historic = drafts.historic.coreByProject[this.address.projectId]
        if (historic) strip(historic)
      })
    } else {
      this._onDiskStateAtom.reduce((state) => {
        const historic = {...state.historic}
        strip(historic)
        return {...state, historic}
      })
    }
  }

  /**
   * After reconfigure, remove historic statics/tracks for top-level props that
   * are no longer present in the object's config.
   */
  _stripPropsMissingFromConfig(
    sheetId: SheetId,
    objectKey: ObjectAddressKey,
    config: PropTypeConfig,
  ) {
    const stripHistoric = (historic: ProjectState['historic']) => {
      const sheetState = historic.sheetsById[sheetId]
      if (!sheetState) return
      const orphaned = getOrphanedTopLevelPropPathEncodings(
        config,
        sheetState,
        objectKey,
      )
      if (orphaned.size === 0) return
      stripTransientPropsFromObjectInSheetState(sheetState, objectKey, orphaned)
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const historic = drafts.historic.coreByProject[this.address.projectId]
        if (historic) stripHistoric(historic)
      })
    } else {
      this._onDiskStateAtom.reduce((state) => {
        const historic = {...state.historic}
        stripHistoric(historic)
        return {...state, historic}
      })
    }

    const stripAhistoric = (ahistoric: ProjectAhistoricState) => {
      const sheetState = ahistoric.sheetsById?.[sheetId]
      if (!sheetState) return
      const orphaned = getOrphanedTopLevelPropPathEncodings(
        config,
        sheetState,
        objectKey,
      )
      if (orphaned.size === 0) return
      const staticOverrides = sheetState.staticOverrides.byObject[objectKey]
      if (staticOverrides) {
        sheetState.staticOverrides.byObject[objectKey] =
          stripTransientPathsFromSerializableMap(staticOverrides, orphaned)
      }
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const ahistoric = drafts.ahistoric.coreByProject[this.address.projectId]
        if (ahistoric) stripAhistoric(ahistoric)
      })
    } else {
      this._mutateCoreAhistoric(stripAhistoric)
    }
  }

  _stripTransientPropsFromHistoric(
    sheetId: SheetId,
    objectKey: ObjectAddressKey,
    transientPaths: ReadonlySet<PathToProp_Encoded>,
  ) {
    if (transientPaths.size === 0) return

    const strip = (historic: ProjectState['historic']) => {
      const sheetState = historic.sheetsById[sheetId]
      if (!sheetState) return
      stripTransientPropsFromObjectInSheetState(
        sheetState,
        objectKey,
        transientPaths,
      )
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const historic = drafts.historic.coreByProject[this.address.projectId]
        if (historic) strip(historic)
      })
    } else {
      this._onDiskStateAtom.reduce((state) => {
        const historic = {...state.historic}
        strip(historic)
        return {...state, historic}
      })
    }
  }

  _stripSequenceTracksFromHistoric(
    sheetId: SheetId,
    objectKey: ObjectAddressKey,
    propPaths: ReadonlySet<PathToProp_Encoded>,
  ) {
    if (propPaths.size === 0) return

    const strip = (historic: ProjectState['historic']) => {
      const sheetState = historic.sheetsById[sheetId]
      if (!sheetState) return
      stripSequenceTracksForPathsFromObjectInSheetState(
        sheetState,
        objectKey,
        propPaths,
      )
    }

    if (this._studio) {
      this._studio.transaction(({drafts}) => {
        const historic = drafts.historic.coreByProject[this.address.projectId]
        if (historic) strip(historic)
      })
    } else {
      this._onDiskStateAtom.reduce((state) => {
        const historic = {...state.historic}
        strip(historic)
        return {...state, historic}
      })
    }
  }

  /** Re-initialize studio state from this project's `config.state`. */
  async reinitializeStateFromConfig(): Promise<void> {
    if (!this._studio) {
      throw new Error(
        `Cannot reinitialize project ${this.address.projectId}: not attached to studio`,
      )
    }
    await initialiseProjectState(this._studio, this, this.config.state)
  }
}
