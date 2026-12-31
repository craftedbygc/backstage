import type Project from '@unseenco/backstage/projects/Project'
import type Sequence from '@unseenco/backstage/sequences/Sequence'
import LiteSequence from '@unseenco/backstage/sequences/LiteSequence'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SheetObjectPropTypeConfig} from '@unseenco/backstage/sheets/BackstageSheet'
import BackstageSheet from '@unseenco/backstage/sheets/BackstageSheet'
import type {SheetAddress} from '@unseenco/backstage-shared/utils/addresses'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type SheetTemplate from './SheetTemplate'
import type {
  ObjectAddressKey,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import {
  isSheetPropsObjectKey,
  SHEET_PROPS_OBJECT_KEY,
} from '@unseenco/backstage-shared/utils/sheetProps'
import type {
  TransientPropPath,
  StaticPropPath,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import type {SharedObjectOption} from '@unseenco/backstage-shared/utils/sharedObjects'
import type {StrictRecord} from '@unseenco/backstage-shared/utils/types'
import type {ILogger} from '@unseenco/backstage-shared/logger'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import {
  getOrCreateFullSequence,
  getOrCreateWholeSheetObject,
  stopFullSequences,
} from './sheetGetSequenceFull'
import SheetFactories from './SheetFactories'
import {
  clearGsapRegistriesForSheetAddress,
  clearGsapRegistriesForSheetObject,
} from '@unseenco/backstage-shared/gsap/clearGsapRegistriesForSheet'
import {
  disposeRuntimeIntegrationsForSheet,
  enableAnimeSequenceBridgeForSheet,
  enableGsapSequenceBridgeForSheet,
  reattachGsapBridgeForSheet,
  setPageScrollDriverForSheet,
  syncPageScrollDriverForSheet,
} from './sheetPageScrollAndGsapFull'
import {
  DEFAULT_SEQUENCE_VARIANT,
  validateSequenceVariantIdOrThrow,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SheetSequenceMode} from '@unseenco/backstage/sheets/sheetSequenceMode'
import type {ScrollDriver} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'

type SheetObjectMap = StrictRecord<ObjectAddressKey, SheetObject>

/**
 * Future: `nativeObject` Idea is to potentially allow the user to provide their own
 * object in to the object call as a way to keep a handle to an underlying object via
 * the {@link ISheetObject}.
 *
 * For example, a THREEjs object or an HTMLElement is passed in.
 */
export type ObjectNativeObject = unknown

export default class Sheet {
  private readonly _objects: Atom<SheetObjectMap> = new Atom<SheetObjectMap>({})
  private readonly _sequences: Record<string, Sequence> = {}
  private readonly _liteSequences: Record<string, LiteSequence> = {}
  private readonly _activeSequenceVariant = new Atom<SequenceVariantId>(
    DEFAULT_SEQUENCE_VARIANT,
  )
  /** What the page last passed to `setActiveSequenceVariant()`, if it has. */
  private readonly _pageSequenceVariant = new Atom<
    SequenceVariantId | undefined
  >(undefined)
  readonly pageSequenceVariantP = this._pageSequenceVariant.pointer
  /**
   * When Studio is open, it sets this to control which variant is used for
   * value resolution (preview). User code can still update `_activeSequenceVariant`
   * via `setActiveSequenceVariant()` without affecting the Studio preview.
   *
   * Studio remembers this across page loads, so the sheet may not declare it
   * (any more, or yet): see `effectiveActiveSequenceVariantD`.
   */
  private readonly _studioPreviewVariantOverride = new Atom<
    SequenceVariantId | undefined
  >(undefined)
  private readonly _sequenceMode = new Atom<SheetSequenceMode>('time')
  readonly sequenceModeP = this._sequenceMode.pointer
  /** @internal Used by full-runtime scroll/GSAP helpers (`sheetPageScrollAndGsapFull`). */
  _pageScrollDisposer: VoidFn | undefined
  /** @internal */
  _customPageScrollDriver: ScrollDriver | undefined
  /** @internal */
  _gsapBridgeDisposer: VoidFn | undefined
  /** @internal */
  _animeBridgeDisposer: VoidFn | undefined
  /** @internal */
  _effectiveVariantRuntimeSyncDisposer: VoidFn | undefined
  readonly activeSequenceVariantP = this._activeSequenceVariant.pointer
  readonly effectiveActiveSequenceVariantD: Prism<SequenceVariantId>
  readonly address: SheetAddress
  readonly publicApi: BackstageSheet
  readonly project: Project
  readonly objectsP = this._objects.pointer
  /** Makes the objects that were added in Studio. */
  readonly factories = new SheetFactories(this)
  type: 'Backstage_Sheet' = 'Backstage_Sheet'
  private _lazyLogger: ILogger | undefined

  get _logger(): ILogger {
    return (this._lazyLogger ??= this.project._logger.named(
      'Sheet',
      this.instanceId,
    ))
  }

  constructor(
    readonly template: SheetTemplate,
    public readonly instanceId: SheetInstanceId,
  ) {
    this.project = template.project
    this.address = {
      ...template.address,
      sheetInstanceId: this.instanceId,
    }

    this.publicApi = new BackstageSheet(this)

    this.effectiveActiveSequenceVariantD = prism(() => {
      const studioOverride = val(this._studioPreviewVariantOverride.pointer)
      if (studioOverride !== undefined) {
        return this.template.getSequenceVariants().includes(studioOverride)
          ? studioOverride
          : DEFAULT_SEQUENCE_VARIANT
      }
      return val(this._activeSequenceVariant.pointer)
    })
  }

  /**
   * @remarks At some point, we have to reconcile the concept of "an object"
   * with that of "an element."
   */
  createObject(
    objectKey: ObjectAddressKey,
    nativeObject: ObjectNativeObject,
    config: SheetObjectPropTypeConfig,
    visibleInOutline?: boolean,
    transient?: readonly TransientPropPath[],
    staticPropPaths?: readonly StaticPropPath[],
    outlineOrder?: number,
    shared?: SharedObjectOption,
    typeLabel?: string,
  ): SheetObject {
    const objTemplate = this.template.getObjectTemplate(
      objectKey,
      nativeObject,
      config,
      transient,
      staticPropPaths,
    )

    if (visibleInOutline !== undefined) {
      objTemplate.setVisibleInOutline(visibleInOutline)
    }

    if (outlineOrder !== undefined) {
      objTemplate.setOutlineOrder(outlineOrder)
    }

    if (shared !== undefined) {
      objTemplate.setShared(shared, config)
    }

    if (typeLabel !== undefined) {
      objTemplate.setTypeLabel(typeLabel)
    }

    const object = objTemplate.createInstance(this, nativeObject, config)

    this._objects['_setKey'](objectKey, object)
    this.project._remoteSync.registerObject(object)

    return object
  }

  getObject(key: ObjectAddressKey): SheetObject | undefined {
    return this._objects.get()[key]
  }

  getObjects(): SheetObject[] {
    return Object.values(this._objects.get()).filter(
      (obj): obj is SheetObject =>
        !!obj && !isSheetPropsObjectKey(obj.address.objectKey),
    )
  }

  getSheetPropsObject(): SheetObject | undefined {
    return this.getObject(SHEET_PROPS_OBJECT_KEY)
  }

  /**
   * Stands for the whole sheet where Studio needs an object: it carries the
   * clips of other sheets. It has no props and is not one of the sheet's
   * objects, so nothing lists it. `undefined` in Lite.
   */
  getWholeSheetObject(): SheetObject | undefined {
    if (!isBackstageLiteMode()) return getOrCreateWholeSheetObject(this)
    return undefined
  }

  deleteObject(objectKey: ObjectAddressKey) {
    const obj = this._objects.get()[objectKey]
    this._objects['_deleteKey'](objectKey)
    if (obj) {
      if (!isBackstageLiteMode()) clearGsapRegistriesForSheetObject(obj)
      this.project._remoteSync.unregisterObject(obj)
      obj._notifyDetached()
    }
  }

  /**
   * Runtime-only teardown: pause sequences, detach all objects, end the
   * listeners of both, and remove this sheet instance from the project.
   * Persisted state is kept.
   */
  unload() {
    this.disposeRuntimeIntegrations()
    if (!isBackstageLiteMode()) {
      // By address, which a new sheet may have if this one is already unloaded
      if (this.project._isSheetLoaded(this)) {
        clearGsapRegistriesForSheetAddress(this.address)
      }
      stopFullSequences(this, this._sequences)
    }
    this.factories.dispose()
    for (const objectKey of Object.keys(
      this._objects.get(),
    ) as ObjectAddressKey[]) {
      this.deleteObject(objectKey)
    }
    this.project._unloadSheetInstance(this)
  }

  getSequence(variant?: SequenceVariantId): Sequence {
    const variantId = variant ?? val(this._activeSequenceVariant.pointer)
    if (isBackstageLiteMode()) {
      if (!this._liteSequences[variantId]) {
        this._liteSequences[variantId] = new LiteSequence()
      }
      return this._liteSequences[variantId]! as unknown as Sequence
    } else {
      return getOrCreateFullSequence(this, this._sequences, variantId)
    }
  }

  getActiveSequenceVariant(): SequenceVariantId {
    return this._activeSequenceVariant.get()
  }

  setActiveSequenceVariant(variant: SequenceVariantId): void {
    const variantId = validateSequenceVariantIdOrThrow(
      variant,
      'sheet.setActiveSequenceVariant',
    )
    const registeredVariants = this.template.getSequenceVariants()
    if (!registeredVariants.includes(variantId)) {
      throw new Error(
        `Variant "${variantId}" is not registered on this sheet. ` +
          `Registered variants: ${registeredVariants.join(', ')}. ` +
          `Register variants via sheet.declareSequenceVariants([...]).`,
      )
    }
    this._activeSequenceVariant.set(variantId)
    this._pageSequenceVariant.set(variantId)
  }

  /**
   * The variant Studio shows. One the sheet doesn't declare shows `default`
   * until it is declared.
   */
  setStudioPreviewVariantOverride(
    variant: SequenceVariantId | undefined,
  ): void {
    if (variant === undefined) {
      this._studioPreviewVariantOverride.set(undefined)
      return
    }

    this._studioPreviewVariantOverride.set(
      validateSequenceVariantIdOrThrow(
        variant,
        'sheet.setStudioPreviewVariantOverride',
      ),
    )
  }

  hasStudioPreviewVariantOverride(): boolean {
    return this._studioPreviewVariantOverride.get() !== undefined
  }

  getSequenceMode(): SheetSequenceMode {
    return this._sequenceMode.get()
  }

  setSequenceMode(mode: SheetSequenceMode): void {
    if (!isBackstageLiteMode()) {
      if (this._sequenceMode.get() === mode) return
      this._sequenceMode.set(mode)
      syncPageScrollDriverForSheet(this)
      reattachGsapBridgeForSheet(this)
    }
  }

  enableGsapSequenceBridge(): void {
    if (!isBackstageLiteMode()) enableGsapSequenceBridgeForSheet(this)
  }

  enableAnimeSequenceBridge(): void {
    if (!isBackstageLiteMode()) enableAnimeSequenceBridgeForSheet(this)
  }

  disposeRuntimeIntegrations(): void {
    if (!isBackstageLiteMode()) disposeRuntimeIntegrationsForSheet(this)
  }

  setPageScrollDriver(driver: ScrollDriver | undefined): void {
    if (!isBackstageLiteMode()) setPageScrollDriverForSheet(this, driver)
  }

  getPageScrollDriver(): ScrollDriver | undefined {
    return this._customPageScrollDriver
  }
}
