import {privateAPI, setPrivateAPI} from '@unseenco/backstage/privateAPIs'
import Project from '@unseenco/backstage/projects/Project'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'

import type {ProjectAddress} from '@unseenco/backstage-shared/utils/addresses'
import type {Asset, File} from '@unseenco/backstage-shared/utils/assets'
import type {
  ProjectId,
  SheetId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import {validateInstanceId} from '@unseenco/backstage-shared/utils/sanitizers'
import {validateAndSanitiseSlashedPathOrThrow} from '@unseenco/backstage-shared/utils/slashedPaths'
import {isSharedSheetId} from '@unseenco/backstage-shared/utils/sharedObjects'
import {InvalidArgumentError} from '@unseenco/backstage-shared/utils/errors'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {notify} from '@unseenco/backstage-shared/notify'
import type {SheetSequenceMode} from '@unseenco/backstage/sheets/sheetSequenceMode'
import type {ScrollDriver} from '@unseenco/backstage/sheets/attachSheetScrollDriver'

/**
 * A project's config object (currently the only point of configuration is the project's state)
 */
export type ISheetOptions = {
  /**
   * Whether the sheet appears in the Studio outline panel. Defaults to `true`.
   */
  visible?: boolean
  /**
   * How the sheet sequence maps to the sequencer UI and playback driver.
   * In **`page`** mode the sequence length is fixed at **100** (percent scroll) with **0.1%** snap steps;
   * native document scroll keeps the playhead in sync.
   *
   * @defaultValue `'time'`
   */
  sequenceMode?: SheetSequenceMode
  /**
   * When `true`, enables the GSAP sequence bridge for this sheet (required for `@unseenco/backstage/gsap`).
   */
  gsap?: boolean
  /**
   * When `true`, enables the sequence bridge for Anime.js animations on this sheet (required for
   * `@unseenco/backstage/animejs`). It is the same bridge as `gsap`, so setting both is fine.
   */
  animejs?: boolean
  /**
   * Custom scroll driver for **`page`** mode (Lenis, overflow element, etc.).
   * When omitted in page mode, native document scroll is used.
   */
  scrollDriver?: ScrollDriver
}

/** Options passed to {@link getProject} when creating or attaching to a project. */
export type IProjectConfig = {
  /**
   * The state of the project, as [exported](https://backstage.unseen.co/docs/guide/build/projects#state) by the studio.
   */
  state?: $IntentionalAny
  assets?: {
    /**
     * The folder your asset files are served from.
     *
     * @defaultValue `''`, the site root
     */
    baseUrl?: string
  }
  /**
   * The default number of decimal places to use for number props in the Studio.
   * Can be overridden per prop via `types.number(defaultValue, {precision})`.
   *
   * @defaultValue 3
   */
  numberPrecision?: number
}

// export type IProjectConfigExperiments = {
//   /**
//    * Defaults to using global `console` with style args.
//    *
//    * (TODO: check for browser environment before using style args)
//    */
//   logger?: IBackstageLoggerConfig
//   /**
//    * Defaults:
//    *  * `production` builds: console - error
//    *  * `development` builds: console - error, warning
//    */
//   logging?: IBackstageLoggingConfig
// }

/**
 * A Backstage.js project
 */
export interface IProject {
  /** Discriminator for Backstage.js public project instances. */
  readonly type: 'Backstage_Project_PublicAPI'
  /**
   * If `@unseenco/backstage/studio` is used, this promise would resolve when studio has loaded
   * the state of the project into memory.
   *
   * If `@unseenco/backstage/studio` is not used, this promise resolves right after the project is created.
   */
  readonly ready: Promise<void>
  /**
   * Shows whether the project is ready to be used.
   * Better to use {@link IProject.ready}, which is a promise that would
   * resolve when the project is ready.
   */
  readonly isReady: boolean
  /**
   * The project's address
   */
  readonly address: ProjectAddress

  /**
   * Creates a Sheet under the project
   * @param sheetId - Sheets are identified by their `sheetId`, which must be a string of at least 3 characters
   * @param instanceIdOrOpts - Optionally provide an `instanceId`, or pass sheet options (e.g. `{ sequenceMode: 'page', gsap: true }`)
   * @param opts - Sheet options such as `{ visible: false }`, `sequenceMode`, or `gsap`
   * @returns The newly created Sheet
   *
   * **Docs: https://backstage.unseen.co/docs/guide/build/sheets**
   */
  sheet(sheetId: string, instanceIdOrOpts?: string | ISheetOptions): ISheet
  /**
   * Creates a Sheet under the project (overload with explicit `instanceId`).
   *
   * @param sheetId - Sheets are identified by their `sheetId`, which must be a string of at least 3 characters
   * @param instanceId - Instance id when creating multiple instances of the same sheet
   * @param opts - Sheet options such as `{ visible: false }`, `sequenceMode`, or `gsap`
   * @returns The newly created Sheet
   */
  sheet(sheetId: string, instanceId: string, opts?: ISheetOptions): ISheet

  /**
   * Returns all currently loaded sheet instances under this project.
   *
   * Use with {@link ISheet.detachObject} or {@link ISheet.unload} to tear down
   * individual sheets/objects at runtime. Persisted project state is not cleared.
   */
  getSheets(): ISheet[]

  /**
   * Unloads one sheet and its attached objects from memory, and ends the
   * listeners on them. See {@link ISheet.unload}.
   *
   * Runtime-only: persisted prop overrides and sequence data are kept. Calling
   * {@link IProject.sheet} again with the same `sheetId` recreates the sheet.
   *
   * @param sheetId - The sheet id previously given to {@link IProject.sheet}
   * @param instanceId - If provided, only that instance is unloaded. If omitted,
   *   all loaded instances of `sheetId` are unloaded.
   */
  unloadSheet(sheetId: string, instanceId?: string): void

  /**
   * Unloads every currently loaded sheet and its objects from memory, and ends
   * the listeners on them. See {@link ISheet.unload}.
   *
   * Runtime-only: persisted project state is kept.
   */
  unloadSheets(): void

  /**
   * Returns the URL for an asset.
   *
   * @param asset - The asset to get the URL for
   * @returns The URL for the asset, or `undefined` if the asset is not found
   */
  getAssetUrl(asset: Asset | File): string | undefined
}

export default class BackstageProject implements IProject {
  get type(): 'Backstage_Project_PublicAPI' {
    return 'Backstage_Project_PublicAPI'
  }
  /**
   * @internal
   */
  constructor(id: string, config: IProjectConfig = {}) {
    setPrivateAPI(this, new Project(id as ProjectId, config, this))
  }

  get ready(): Promise<void> {
    return privateAPI(this).ready
  }

  get isReady(): boolean {
    return privateAPI(this).isReady()
  }

  get address(): ProjectAddress {
    return {...privateAPI(this).address}
  }

  getAssetUrl(asset: Asset): string | undefined {
    // probably should put this in project.getAssetUrl but this will do for now
    if (!this.isReady) {
      console.error(
        'Calling `project.getAssetUrl()` before `project.ready` is resolved, will always return `undefined`. ' +
          'Either use `project.ready.then(() => project.getAssetUrl())` or `await project.ready` before calling `project.getAssetUrl()`.',
      )
      return undefined
    }

    return asset.id
      ? privateAPI(this).assetStorage.getAssetUrl(asset.id)
      : undefined
  }

  sheet(
    sheetId: string,
    instanceIdOrOpts: string | ISheetOptions = 'default',
    opts?: ISheetOptions,
  ): ISheet {
    const sanitizedPath = validateAndSanitiseSlashedPathOrThrow(
      sheetId,
      'project.sheet',
    )

    if (isSharedSheetId(sanitizedPath)) {
      throw new InvalidArgumentError(
        `The sheet id "${sanitizedPath}" is reserved for the values of shared objects. Use another id.`,
      )
    }

    let instanceId: string = 'default'
    let sheetOpts: ISheetOptions | undefined

    if (typeof instanceIdOrOpts === 'string') {
      instanceId = instanceIdOrOpts
      sheetOpts = opts
    } else {
      sheetOpts = instanceIdOrOpts
    }

    if (process.env.NODE_ENV !== 'production') {
      validateInstanceId(
        instanceId,
        'instanceId in project.sheet(sheetId, instanceId)',
        true,
      )
    }

    return privateAPI(this).getOrCreateSheet(
      sanitizedPath as SheetId,
      instanceId as SheetInstanceId,
      sheetOpts,
    ).publicApi
  }

  getSheets(): ISheet[] {
    return privateAPI(this)
      .getSheets()
      .map((sheet) => sheet.publicApi)
  }

  unloadSheet(sheetId: string, instanceId?: string): void {
    const sanitizedPath = validateAndSanitiseSlashedPathOrThrow(
      sheetId,
      'project.unloadSheet',
    )

    let sanitizedInstanceId: SheetInstanceId | undefined
    if (instanceId !== undefined) {
      if (process.env.NODE_ENV !== 'production') {
        validateInstanceId(
          instanceId,
          'instanceId in project.unloadSheet(sheetId, instanceId)',
          true,
        )
      }
      sanitizedInstanceId = instanceId as SheetInstanceId
    }

    const unloaded = privateAPI(this).unloadSheet(
      sanitizedPath as SheetId,
      sanitizedInstanceId,
    )

    if (!unloaded) {
      const instanceHint =
        instanceId !== undefined ? ` (instance "${instanceId}")` : ''
      notify.warning(
        `Couldn't unload sheet "${sanitizedPath}"${instanceHint}`,
        `There is no loaded sheet with id "${sanitizedPath}"${instanceHint}.

To fix this, make sure you are calling \`project.unloadSheet\` with a sheet that was previously created via \`project.sheet(...)\`.`,
      )
      console.warn(
        `Sheet "${sanitizedPath}"${instanceHint} is not currently loaded.`,
      )
    }
  }

  unloadSheets(): void {
    privateAPI(this).unloadSheets()
  }
}
