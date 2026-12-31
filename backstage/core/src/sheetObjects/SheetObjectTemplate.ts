import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetTemplate from '@unseenco/backstage/sheets/SheetTemplate'
import type {SheetObjectPropTypeConfig} from '@unseenco/backstage/sheets/BackstageSheet'
import {emptyArray, emptyObject} from '@unseenco/backstage-shared/utils'
import type {
  PathToProp,
  PathToProp_Encoded,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $FixMe,
  $IntentionalAny,
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {Atom, getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import getPropDefaultsOfSheetObject from './getPropDefaultsOfSheetObject'
import SheetObject from './SheetObject'
import isObjectEmpty from './isObjectEmpty'
import {
  getPropConfigByPath,
  isPropConfigComposite,
  propTypeConfigPersists,
  stripNonPersistingPropValuesFromMap,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  createSequenceTracksMapPrism,
  createValidSequenceTracksPrism,
  unsetSequencedProps,
} from './validSequenceTracks'
import type {ValidSequenceTracks} from './validSequenceTracks'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SheetAhistoricState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getEffectiveStaticOverrideForObject,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import cloneDeep from '@unseenco/backstage-shared/utils/cloneDeep'
import type {
  TransientPropPath,
  StaticPropPath,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
  arePropPathsEqual,
  isPathUnderTransientPrefix,
  normalizeTransientPropPaths,
  normalizeStaticPropPaths,
  registerObjectTransientPropPaths,
  stripTransientPathsFromSerializableMap,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
  areSharedLinksEqual,
  isPathLocalToSheet,
  normalizeSharedOption,
  registerObjectSharedLink,
} from '@unseenco/backstage-shared/utils/sharedObjects'
import type {
  SharedLink,
  SharedObjectOption,
} from '@unseenco/backstage-shared/utils/sharedObjects'
import {registerObjectPropConfig} from '@unseenco/backstage-shared/utils/defaultPropValues'
import {InvalidArgumentError} from '@unseenco/backstage-shared/utils/errors'
import type {UnknownShorthandCompoundProps} from '@unseenco/backstage/propTypes/internals'
import {
  compound,
  compoundFromSanitizedProps,
} from '@unseenco/backstage/propTypes'
import {arePropConfigsEqual} from '@unseenco/backstage/propTypes/arePropConfigsEqual'
import {applyNumberPrecisionDefaultsToPropConfig} from '@unseenco/backstage-shared/propTypes/numberPrecision'

/** Lite ignores the sequence tracks a project may have. */
const noSequenceTracks: Prism<ValidSequenceTracks> = prism(
  () => emptyArray as $IntentionalAny,
)
const noSequenceTracksMap: Prism<IPropPathToTrackIdTree> = prism(
  () => emptyObject,
)

/**
 * Given an object like: `{transform: {type: 'absolute', position: {x: 0}}}`,
 * if both `transform.type` and `transform.position.x` are sequenced, this
 * type would look like:
 *
 * ```ts
 * {
 *   transform: {
 *     type: 'SDFJSDFJ', // track id of transform.type
 *     position: {
 *       x: 'NCXNS' // track id of transform.position.x
 *     }
 *   }
 * }
 * ```
 */
export type IPropPathToTrackIdTree = {
  [propName in string]?: SequenceTrackId | IPropPathToTrackIdTree
}

/** The options of `sheet.object()` that decide which saved values and tracks the object has. */
type ITemplateOptions = {
  transient: ReadonlySet<PathToProp_Encoded>
  static: ReadonlySet<PathToProp_Encoded>
  shared: SharedLink | undefined
}

/**
 * TODO: Add documentation, and share examples of sheet objects.
 *
 * See {@link SheetObject} for more information.
 */
export default class SheetObjectTemplate {
  readonly address: WithoutSheetInstance<SheetObjectAddress>
  readonly type: 'Backstage_SheetObjectTemplate' =
    'Backstage_SheetObjectTemplate'
  protected _config: Atom<SheetObjectPropTypeConfig>
  /**
   * Runtime-only list of other sheet objects whose props are shown in this
   * object's Studio details pane. Not persisted to project state.
   */
  readonly showPropsOf_atom: Atom<SheetObject[]>
  readonly _cache = new SimpleCache()
  readonly project: Project
  readonly pointerToSheetState: Pointer<SheetState_Historic | undefined>
  readonly pointerToAhistoricSheetState: Pointer<
    SheetAhistoricState | undefined
  >
  private readonly _options: Atom<ITemplateOptions>
  /** How many instances of the sheet have the object now. */
  private _instanceCount = 0
  private readonly _visibleInOutline_atom = new Atom<boolean>(true)
  private readonly _outlineOrder_atom = new Atom<number | undefined>(undefined)
  /**
   * Runtime-only short type name shown beside the object in Studio's outline
   * and details header. Not persisted to project state.
   */
  readonly typeLabel_atom = new Atom<string | undefined>(undefined)

  get staticConfig() {
    return this._config.get()
  }

  private _withNumberPrecisionDefaults(
    config: SheetObjectPropTypeConfig,
    project: Project = this.project,
  ): SheetObjectPropTypeConfig {
    const {numberPrecision} = project.config
    // Without one, props keep no precision and Studio uses its own setting.
    if (numberPrecision === undefined) return config
    return applyNumberPrecisionDefaultsToPropConfig(config, numberPrecision)
  }

  get configPointer() {
    return this._config.pointer
  }

  get showPropsOf() {
    return this.showPropsOf_atom.get()
  }

  get showPropsOfPointer() {
    return this.showPropsOf_atom.pointer
  }

  constructor(
    readonly sheetTemplate: SheetTemplate,
    objectKey: ObjectAddressKey,
    nativeObject: unknown,
    config: SheetObjectPropTypeConfig,
    transient?: readonly TransientPropPath[],
    staticPropPaths?: readonly StaticPropPath[],
  ) {
    this.address = {...sheetTemplate.address, objectKey}
    const configWithPrecisionDefaults = this._withNumberPrecisionDefaults(
      config,
      sheetTemplate.project,
    )
    this._config = new Atom(configWithPrecisionDefaults)
    this.showPropsOf_atom = new Atom<SheetObject[]>([])
    this._options = new Atom<ITemplateOptions>({
      transient: normalizeTransientPropPaths(transient, config, objectKey),
      static: normalizeStaticPropPaths(staticPropPaths, config, objectKey),
      shared: undefined,
    })
    this.project = sheetTemplate.project
    registerObjectTransientPropPaths(
      this.address.projectId,
      this.address.sheetId,
      objectKey,
      this._options.get().transient,
    )
    registerObjectPropConfig(
      this.address.projectId,
      this.address.sheetId,
      objectKey,
      configWithPrecisionDefaults,
    )

    this.pointerToSheetState =
      this.sheetTemplate.project.pointers.historic.sheetsById[
        this.address.sheetId
      ]

    this.pointerToAhistoricSheetState =
      this.sheetTemplate.project.pointers.ahistoric.sheetsById[
        this.address.sheetId
      ]

    this._stripTransientFromHistoricState()
    this._stripSequencedStaticPathsFromHistoricState()
    this._stripNonPersistingPropsFromAhistoricState()
  }

  private _stripNonPersistingPropsFromAhistoricState() {
    const config = val(this.configPointer)
    this.project._stripNonPersistingPropsFromAhistoric(
      this.address.sheetId,
      this.address.objectKey,
      config,
    )
    this.project._stripNonPersistingPropsFromHistoric(
      this.address.sheetId,
      this.address.objectKey,
      config,
    )
  }

  private _stripTransientFromHistoricState() {
    const {transient} = this._options.get()
    if (transient.size === 0) return
    this.project._stripTransientPropsFromHistoric(
      this.address.sheetId,
      this.address.objectKey,
      transient,
    )
  }

  private _stripSequencedStaticPathsFromHistoricState() {
    const {static: staticPropPaths} = this._options.get()
    if (staticPropPaths.size === 0) return
    // Lite leaves a project's sequence data as it is.
    if (isBackstageLiteMode()) return
    this.project._stripSequenceTracksFromHistoric(
      this.address.sheetId,
      this.address.objectKey,
      staticPropPaths,
    )
  }

  createInstance(
    sheet: Sheet,
    nativeObject: unknown,
    config: SheetObjectPropTypeConfig,
  ): SheetObject {
    const newConfig = this._withNumberPrecisionDefaults(config)
    // Other instances of the sheet have the same config most of the time. A new one would make their objects work out
    // everything again, for each instance that is added. Without others it costs nothing, and brings in the functions
    // of a custom type that was hot reloaded, which the comparison leaves out.
    if (
      this._instanceCount === 0 ||
      !arePropConfigsEqual(newConfig, this._config.get())
    ) {
      this._config.set(newConfig)
    }
    this._instanceCount++
    return new SheetObject(sheet, this, nativeObject)
  }

  /** Internal: called by an instance when its sheet no longer has it. */
  _onInstanceDetached(): void {
    this._instanceCount--
  }

  reconfigure(config: SheetObjectPropTypeConfig) {
    const configWithPrecisionDefaults =
      this._withNumberPrecisionDefaults(config)
    this._config.set(configWithPrecisionDefaults)
    this._stripNonPersistingPropsFromAhistoricState()
    this.project._stripPropsMissingFromConfig(
      this.address.sheetId,
      this.address.objectKey,
      configWithPrecisionDefaults,
    )
  }

  addProps(config: UnknownShorthandCompoundProps) {
    const existing = this._config.get()
    const additional = compound(config)

    for (const key of Object.keys(additional.props)) {
      if (Object.prototype.hasOwnProperty.call(existing.props, key)) {
        throw new InvalidArgumentError(
          `Cannot add prop "${key}" because it already exists on object "${this.address.objectKey}".`,
        )
      }
    }

    const merged = this._withNumberPrecisionDefaults(
      compoundFromSanitizedProps({
        ...existing.props,
        ...additional.props,
      }),
    )
    this._config.set(merged)
    registerObjectPropConfig(
      this.address.projectId,
      this.address.sheetId,
      this.address.objectKey,
      merged,
    )
    this._stripNonPersistingPropsFromAhistoricState()
  }

  setTransientPropPaths(
    transient: readonly TransientPropPath[],
    config: SheetObjectPropTypeConfig,
  ) {
    const paths = normalizeTransientPropPaths(
      transient,
      config,
      this.address.objectKey,
    )
    if (!arePropPathsEqual(paths, this._options.get().transient)) {
      this._setOption({transient: paths})
    }
    registerObjectTransientPropPaths(
      this.address.projectId,
      this.address.sheetId,
      this.address.objectKey,
      paths,
    )
    this._stripTransientFromHistoricState()
  }

  setStaticPropPaths(
    staticPropPaths: readonly StaticPropPath[],
    config: SheetObjectPropTypeConfig,
  ) {
    const paths = normalizeStaticPropPaths(
      staticPropPaths,
      config,
      this.address.objectKey,
    )
    if (!arePropPathsEqual(paths, this._options.get().static)) {
      this._setOption({static: paths})
    }
    this._stripSequencedStaticPathsFromHistoricState()
  }

  /** Every instance works out its values again, so only call it if the option is another one. */
  private _setOption(option: Partial<ITemplateOptions>) {
    this._options.set({...this._options.get(), ...option})
  }

  isStaticPropPath(path: PathToProp): boolean {
    return isPathUnderTransientPrefix(path, this.getStaticPropPaths())
  }

  isNonSequencablePropPath(path: PathToProp): boolean {
    if (this.isTransientPropPath(path) || this.isStaticPropPath(path)) {
      return true
    }

    const propConfig = getPropConfigByPath(this.staticConfig, path)
    return propConfig
      ? propConfig.type === 'path' ||
          (!isPropConfigComposite(propConfig) &&
            propConfig.custom?.keyframes === false) ||
          !propTypeConfigPersists(propConfig)
      : false
  }

  /** Tracks the option when called inside a prism. */
  getStaticPropPaths(): ReadonlySet<PathToProp_Encoded> {
    return val(this._options.pointer).static
  }

  isTransientPropPath(path: PathToProp): boolean {
    return isPathUnderTransientPrefix(path, this.getTransientPropPaths())
  }

  /** Tracks the option when called inside a prism. */
  getTransientPropPaths(): ReadonlySet<PathToProp_Encoded> {
    return val(this._options.pointer).transient
  }

  /** Sets or clears (`false`) the shared object this one takes its values from. */
  setShared(option: SharedObjectOption, config: SheetObjectPropTypeConfig) {
    const {projectId, sheetId, objectKey} = this.address
    const link = normalizeSharedOption(option, objectKey, config)
    registerObjectSharedLink(projectId, sheetId, objectKey, link)
    if (!areSharedLinksEqual(link, this._options.get().shared)) {
      this._setOption({shared: link})
    }
  }

  /** The shared object this one takes its values from, if any. */
  get sharedLinkPointer(): Pointer<SharedLink | undefined> {
    return this._options.pointer.shared
  }

  /**
   * True when the prop at `path` reads its value from the shared object. Props
   * that never reach the saved state (transient, `persist: false`) don't.
   */
  isSharedPropPath(path: PathToProp): boolean {
    const link = this._options.get().shared
    if (!link || isPathLocalToSheet(link, path)) return false
    if (this.isTransientPropPath(path)) return false
    const propConfig = getPropConfigByPath(this.staticConfig, path)
    return !!propConfig && propTypeConfigPersists(propConfig)
  }

  setShowPropsOf(objects: SheetObject[]): void {
    this.showPropsOf_atom.set(objects)
  }

  get visibleInOutlineP(): Pointer<boolean> {
    return this._visibleInOutline_atom.pointer
  }

  get outlineOrderP(): Pointer<number | undefined> {
    return this._outlineOrder_atom.pointer
  }

  get typeLabelPointer(): Pointer<string | undefined> {
    return this.typeLabel_atom.pointer
  }

  setVisibleInOutline(visible: boolean): void {
    this._visibleInOutline_atom.set(visible)
  }

  /** Tracks the atom when called inside a prism. */
  isVisibleInOutline(): boolean {
    return val(this._visibleInOutline_atom.pointer)
  }

  setOutlineOrder(order: number | undefined): void {
    this._outlineOrder_atom.set(order)
  }

  /** Tracks the atom when called inside a prism. */
  getOutlineOrder(): number | undefined {
    return val(this._outlineOrder_atom.pointer)
  }

  setTypeLabel(label: string | undefined): void {
    this.typeLabel_atom.set(label)
  }

  /** Tracks the atom when called inside a prism. */
  getTypeLabel(): string | undefined {
    return val(this.typeLabel_atom.pointer)
  }

  /**
   * Returns the default values (all defaults are read from the config)
   */
  getDefaultValues(): Prism<SerializableMap> {
    return this._cache.get('getDefaultValues()', () =>
      prism(() => {
        const config = val(this.configPointer)
        return getPropDefaultsOfSheetObject(config)
      }),
    )
  }

  /**
   * Returns values that are set statically (ie, not sequenced, and not defaults)
   * for the given variant. Non-default variants inherit from the default variant.
   */
  getStaticValues(
    sequenceVariant: SequenceVariantId = DEFAULT_SEQUENCE_VARIANT,
  ): Prism<SerializableMap> {
    return this._cache.get('getStaticValues:' + sequenceVariant, () =>
      prism(() => this._readStaticValues(sequenceVariant)),
    )
  }

  /**
   * Returns the values of the shared object this one is linked to, read through
   * this object's own config. They have no sequence variants.
   */
  getSharedStaticValues(): Prism<SerializableMap> {
    return this._cache.get('getSharedStaticValues', () =>
      prism(() => this._readSharedStaticValues()),
    )
  }

  /**
   * Returns values set via an ahistoric (non-undoable) transaction. These are
   * persisted to storage but never recorded in the undo/redo history.
   */
  getAhistoricStaticValues(): Prism<SerializableMap> {
    return this._cache.get('getAhistoricStaticValues', () =>
      prism(() => this._readAhistoricStaticValues()),
    )
  }

  /**
   * Everything that is saved for the object except its keyframes: ahistoric values, those of the shared object on
   * top, and its own static ones on top of both. One prism, since there is one for every object on the page. It
   * recalculates on any edit of the sheet, but then only compares: each layer caches what it made of the same JSON.
   */
  getSavedValues(sequenceVariant: SequenceVariantId): Prism<SerializableMap> {
    return this._cache.get('getSavedValues:' + sequenceVariant, () => {
      const cache = new WeakMap()
      return prism(() =>
        deepMergeWithCache(
          deepMergeWithCache(
            this._readAhistoricStaticValues(),
            this._readSharedStaticValues(),
            cache,
          ),
          this._readStaticValues(sequenceVariant),
          cache,
        ),
      )
    })
  }

  private _readStaticValues(sequenceVariant: SequenceVariantId) {
    return (
      getEffectiveStaticOverrideForObject(
        val(this.pointerToSheetState),
        sequenceVariant,
        this.address.objectKey,
        (saved, variant) =>
          this._readSavedMap(
            'static:' + variant,
            saved,
            this.getTransientPropPaths(),
          ),
      ) ?? emptyObject
    )
  }

  private _readSharedStaticValues(): SerializableMap {
    const {shared, transient} = val(this._options.pointer)
    if (!shared) return emptyObject
    return this._readSavedMap(
      'shared',
      val(this.project.pointers.historic.sheetsById[shared.sheetId])
        ?.staticOverrides?.byObject?.[shared.objectKey],
      transient,
      shared.local,
    )
  }

  private _readAhistoricStaticValues(): SerializableMap {
    return this._readSavedMap(
      'ahistoric',
      val(this.pointerToAhistoricSheetState)?.staticOverrides?.byObject?.[
        this.address.objectKey
      ],
    )
  }

  /** What `_readSavedMap()` last returned for each layer, and what it made that of. */
  private readonly _savedMaps = new Map<
    string,
    {inputs: unknown[]; values: SerializableMap}
  >()

  /**
   * Reads saved JSON through the object's config, without the props at `omit`. Returns the same object for the same
   * JSON: any edit of the sheet ends up here, and a new object would look like a change of this one.
   */
  private _readSavedMap(
    layer: string,
    json: SerializableMap | undefined,
    ...omit: Array<ReadonlySet<PathToProp_Encoded>>
  ): SerializableMap {
    if (!json) return emptyObject
    const config = val(this.configPointer)
    const inputs = [json, config, ...omit]
    const last = this._savedMaps.get(layer)
    if (last && last.inputs.every((input, i) => input === inputs[i])) {
      return last.values
    }
    const values = omit.reduce(
      stripTransientPathsFromSerializableMap,
      stripNonPersistingPropValuesFromMap(
        config.deserializeAndSanitize(json) || emptyObject,
        config,
      ),
    )
    this._savedMaps.set(layer, {inputs, values})
    return values
  }

  /**
   * Filters through the sequenced tracks and returns those tracks who are valid
   * according to the object's prop types, then sorted in the same order as the config
   *
   * Returns an array.
   */
  getArrayOfValidSequenceTracks(
    sequenceVariant: SequenceVariantId,
  ): Prism<ValidSequenceTracks> {
    return this._cache.get(
      `getArrayOfValidSequenceTracks:${sequenceVariant}`,
      () =>
        isBackstageLiteMode()
          ? noSequenceTracks
          : createValidSequenceTracksPrism(this, sequenceVariant),
    )
  }

  /**
   * Filters through the sequenced tracks those tracks that are valid
   * according to the object's prop types.
   *
   * Returns a map.
   *
   * Not available in core.
   */
  getMapOfValidSequenceTracks_forStudio(
    sequenceVariant: SequenceVariantId,
  ): Prism<IPropPathToTrackIdTree> {
    return this._cache.get(
      `getMapOfValidSequenceTracks_forStudio:${sequenceVariant}`,
      () =>
        isBackstageLiteMode()
          ? noSequenceTracksMap
          : createSequenceTracksMapPrism(
              this.getArrayOfValidSequenceTracks(sequenceVariant),
            ),
    )
  }

  getSequenceVariantOwningTrack(
    trackId: SequenceTrackId,
    activeVariant: SequenceVariantId,
  ): SequenceVariantId | undefined {
    const tracks = this.getArrayOfValidSequenceTracks(activeVariant).getValue()
    return tracks.find((t) => t.trackId === trackId)?.trackVariant
  }

  /**
   * @returns The static overrides, shared ones included, that are not sequenced. Returns undefined if there
   * are no static overrides, or if all those static overrides are sequenced.
   */
  getStaticButNotSequencedOverrides(
    sequenceVariant: SequenceVariantId,
  ): Prism<SerializableMap | undefined> {
    return this._cache.get(
      `getStaticButNotSequencedOverrides:${sequenceVariant}`,
      () =>
        prism(() => {
          // A copy, since `unsetSequencedProps()` takes props out of it
          const staticButNotSequencedOverrides = cloneDeep(
            deepMergeWithCache(
              val(this.getSharedStaticValues()),
              val(this.getStaticValues(sequenceVariant)),
              new WeakMap(),
            ),
          ) as SerializableMap

          if (!isBackstageLiteMode()) {
            unsetSequencedProps(
              staticButNotSequencedOverrides,
              val(this.getArrayOfValidSequenceTracks(sequenceVariant)),
            )
          }

          if (isObjectEmpty(staticButNotSequencedOverrides)) {
            return undefined
          } else {
            return staticButNotSequencedOverrides
          }
        }),
    )
  }

  getDefaultsAtPointer(
    pointer: Pointer<unknown>,
  ): SerializableValue | undefined {
    const {path} = getPointerParts(pointer)
    const defaults = this.getDefaultValues().getValue()

    const defaultsAtPath = getDeep(defaults, path)
    return defaultsAtPath as $FixMe
  }
}
