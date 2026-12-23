import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetTemplate from '@unseenco/backstage/sheets/SheetTemplate'
import type {
  SheetObjectActionsConfig,
  SheetObjectPropTypeConfig,
} from '@unseenco/backstage/sheets/BackstageSheet'
import {emptyArray, emptyObject} from '@unseenco/backstage-shared/utils'
import type {
  PathToProp,
  PathToProp_Encoded,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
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
  SerializablePrimitive,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {Atom, getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import set from 'lodash-es/set'
import getPropDefaultsOfSheetObject from './getPropDefaultsOfSheetObject'
import SheetObject from './SheetObject'
import logger from '@unseenco/backstage-shared/logger'
import {
  getPropConfigByPath,
  isPropConfSequencable,
  propTypeConfigPersists,
  stripNonPersistingPropValuesFromMap,
} from '@unseenco/backstage-shared/propTypes/utils'
import getOrderingOfPropTypeConfig from './getOrderingOfPropTypeConfig'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SheetAhistoricState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getEffectiveStaticOverrideForObject,
  mergeSequenceTrackMaps,
  valUnsequencedPropPathsForObject,
  valTrackIdByPropPathForObject,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {cloneDeep, merge, unset} from 'lodash-es'
import type {
  TransientPropPath,
  StaticPropPath,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {
  isPathUnderTransientPrefix,
  normalizeTransientPropPaths,
  normalizeStaticPropPaths,
  registerObjectTransientPropPaths,
  stripTransientPathsFromSerializableMap,
} from '@unseenco/backstage-shared/utils/transientPropPaths'
import {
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
import {applyNumberPrecisionDefaultsToPropConfig} from '@unseenco/backstage-shared/propTypes/numberPrecision'

function isObjectEmpty(obj: unknown): boolean {
  return (
    typeof obj === 'object' && obj !== null && Object.keys(obj).length === 0
  )
}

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
  readonly _temp_actions_atom: Atom<SheetObjectActionsConfig>
  /**
   * Runtime-only list of other sheet objects whose props are shown in this
   * object's Studio details pane. Not persisted to project state.
   */
  readonly showPropsOf_atom: Atom<SheetObject[]>
  readonly _cache = new SimpleCache()
  readonly project: Project
  readonly pointerToSheetState: Pointer<SheetState_Historic | undefined>
  readonly pointerToStaticOverrides: Pointer<
    SerializableMap<SerializablePrimitive> | undefined
  >
  readonly pointerToAhistoricSheetState: Pointer<
    SheetAhistoricState | undefined
  >
  readonly pointerToAhistoricStaticOverrides: Pointer<
    SerializableMap<SerializablePrimitive> | undefined
  >
  private _transientPropPaths: ReadonlySet<PathToProp_Encoded> = new Set()
  private _staticPropPaths: ReadonlySet<PathToProp_Encoded> = new Set()
  private readonly _sharedLink = new Atom<SharedLink | undefined>(undefined)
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

  get _temp_actions() {
    return this._temp_actions_atom.get()
  }

  get _temp_actionsPointer() {
    return this._temp_actions_atom.pointer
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
    _temp_actions: SheetObjectActionsConfig,
    transient?: readonly TransientPropPath[],
    staticPropPaths?: readonly StaticPropPath[],
  ) {
    this.address = {...sheetTemplate.address, objectKey}
    const configWithPrecisionDefaults = this._withNumberPrecisionDefaults(
      config,
      sheetTemplate.project,
    )
    this._config = new Atom(configWithPrecisionDefaults)
    this._temp_actions_atom = new Atom(_temp_actions)
    this.showPropsOf_atom = new Atom<SheetObject[]>([])
    this._transientPropPaths = normalizeTransientPropPaths(
      transient,
      config,
      objectKey,
    )
    this._staticPropPaths = normalizeStaticPropPaths(
      staticPropPaths,
      config,
      objectKey,
    )
    this.project = sheetTemplate.project
    registerObjectTransientPropPaths(
      this.address.projectId,
      this.address.sheetId,
      objectKey,
      this._transientPropPaths,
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

    this.pointerToStaticOverrides =
      this.pointerToSheetState.staticOverrides.byObject[this.address.objectKey]

    this.pointerToAhistoricSheetState =
      this.sheetTemplate.project.pointers.ahistoric.sheetsById[
        this.address.sheetId
      ]

    this.pointerToAhistoricStaticOverrides =
      this.pointerToAhistoricSheetState.staticOverrides.byObject[
        this.address.objectKey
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
    if (this._transientPropPaths.size === 0) return
    this.project._stripTransientPropsFromHistoric(
      this.address.sheetId,
      this.address.objectKey,
      this._transientPropPaths,
    )
  }

  private _stripSequencedStaticPathsFromHistoricState() {
    if (this._staticPropPaths.size === 0) return
    this.project._stripSequenceTracksFromHistoric(
      this.address.sheetId,
      this.address.objectKey,
      this._staticPropPaths,
    )
  }

  createInstance(
    sheet: Sheet,
    nativeObject: unknown,
    config: SheetObjectPropTypeConfig,
  ): SheetObject {
    this._config.set(this._withNumberPrecisionDefaults(config))
    return new SheetObject(sheet, this, nativeObject)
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
    this._transientPropPaths = normalizeTransientPropPaths(
      transient,
      config,
      this.address.objectKey,
    )
    registerObjectTransientPropPaths(
      this.address.projectId,
      this.address.sheetId,
      this.address.objectKey,
      this._transientPropPaths,
    )
    this._stripTransientFromHistoricState()
  }

  setStaticPropPaths(
    staticPropPaths: readonly StaticPropPath[],
    config: SheetObjectPropTypeConfig,
  ) {
    this._staticPropPaths = normalizeStaticPropPaths(
      staticPropPaths,
      config,
      this.address.objectKey,
    )
    this._stripSequencedStaticPathsFromHistoricState()
  }

  isStaticPropPath(path: PathToProp): boolean {
    return isPathUnderTransientPrefix(path, this._staticPropPaths)
  }

  isNonSequencablePropPath(path: PathToProp): boolean {
    if (this.isTransientPropPath(path) || this.isStaticPropPath(path)) {
      return true
    }

    const propConfig = getPropConfigByPath(this.staticConfig, path)
    return propConfig ? !propTypeConfigPersists(propConfig) : false
  }

  getStaticPropPaths(): ReadonlySet<PathToProp_Encoded> {
    return this._staticPropPaths
  }

  isTransientPropPath(path: PathToProp): boolean {
    return isPathUnderTransientPrefix(path, this._transientPropPaths)
  }

  getTransientPropPaths(): ReadonlySet<PathToProp_Encoded> {
    return this._transientPropPaths
  }

  /** Sets or clears (`false`) the shared object this one takes its values from. */
  setShared(option: SharedObjectOption, config: SheetObjectPropTypeConfig) {
    const {projectId, sheetId, objectKey} = this.address
    const link = normalizeSharedOption(option, objectKey, config)
    this._sharedLink.set(link)
    registerObjectSharedLink(projectId, sheetId, objectKey, link)
  }

  /** The shared object this one takes its values from, if any. */
  get sharedLinkPointer(): Pointer<SharedLink | undefined> {
    return this._sharedLink.pointer
  }

  /**
   * True when the prop at `path` reads its value from the shared object. Props
   * that never reach the saved state (transient, `persist: false`) don't.
   */
  isSharedPropPath(path: PathToProp): boolean {
    const link = this._sharedLink.get()
    if (!link || isPathLocalToSheet(link, path)) return false
    if (this.isTransientPropPath(path)) return false
    const propConfig = getPropConfigByPath(this.staticConfig, path)
    return !!propConfig && propTypeConfigPersists(propConfig)
  }

  /**
   * The `actions` api is temporary until we implement events.
   */
  _temp_setActions(actions: SheetObjectActionsConfig) {
    this._temp_actions_atom.set(actions)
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
    return this._cache.get(`getStaticValues:${sequenceVariant}`, () =>
      prism(() => {
        const sheetState = val(this.pointerToSheetState)
        const json =
          getEffectiveStaticOverrideForObject(
            sheetState,
            sequenceVariant,
            this.address.objectKey,
          ) ?? {}

        const config = val(this.configPointer)
        const deserialized = config.deserializeAndSanitize(json) || {}
        const withoutNonPersisting = stripNonPersistingPropValuesFromMap(
          deserialized,
          config,
        )
        if (this._transientPropPaths.size > 0) {
          return stripTransientPathsFromSerializableMap(
            withoutNonPersisting,
            this._transientPropPaths,
          )
        }
        return withoutNonPersisting
      }),
    )
  }

  /**
   * Returns the values of the shared object this one is linked to, read through
   * this object's own config. They have no sequence variants.
   */
  getSharedStaticValues(): Prism<SerializableMap> {
    return this._cache.get('getSharedStaticValues', () =>
      prism(() => {
        const link = val(this._sharedLink.pointer)
        if (!link) return emptyObject as SerializableMap
        const json = val(
          this.project.pointers.historic.sheetsById[link.sheetId]
            .staticOverrides.byObject[link.objectKey],
        )
        if (!json) return emptyObject as SerializableMap

        const config = val(this.configPointer)
        const values = stripNonPersistingPropValuesFromMap(
          config.deserializeAndSanitize(json) || {},
          config,
        )
        return stripTransientPathsFromSerializableMap(
          stripTransientPathsFromSerializableMap(values, link.local),
          this._transientPropPaths,
        )
      }),
    )
  }

  /**
   * Returns values set via an ahistoric (non-undoable) transaction. These are
   * persisted to storage but never recorded in the undo/redo history.
   */
  getAhistoricStaticValues(): Prism<SerializableMap> {
    return this._cache.get('getAhistoricStaticValues', () =>
      prism(() => {
        const json = val(this.pointerToAhistoricStaticOverrides) ?? {}
        const config = val(this.configPointer)
        const deserialized = config.deserializeAndSanitize(json) || {}
        return stripNonPersistingPropValuesFromMap(deserialized, config)
      }),
    )
  }

  /**
   * Filters through the sequenced tracks and returns those tracks who are valid
   * according to the object's prop types, then sorted in the same order as the config
   *
   * Returns an array.
   */
  getArrayOfValidSequenceTracks(sequenceVariant: SequenceVariantId): Prism<
    Array<{
      pathToProp: PathToProp
      trackId: SequenceTrackId
      trackVariant: SequenceVariantId
    }>
  > {
    return this._cache.get(
      `getArrayOfValidSequenceTracks:${sequenceVariant}`,
      () =>
        prism(
          (): Array<{
            pathToProp: PathToProp
            trackId: SequenceTrackId
            trackVariant: SequenceVariantId
          }> => {
            const effectiveSequenceVariant = isSheetPropsObjectKey(
              this.address.objectKey,
            )
              ? DEFAULT_SEQUENCE_VARIANT
              : sequenceVariant

            const pointerToSheetState =
              this.project.pointers.historic.sheetsById[this.address.sheetId]

            // Re-subscribe when variant overrides change (copies/clears per-variant tracks).
            val(pointerToSheetState.variantObjectOverrides)

            const defaultTrackIdByPropPath = valTrackIdByPropPathForObject(
              pointerToSheetState,
              DEFAULT_SEQUENCE_VARIANT,
              this.address.objectKey,
            )

            const variantTrackIdByPropPath =
              effectiveSequenceVariant === DEFAULT_SEQUENCE_VARIANT
                ? undefined
                : valTrackIdByPropPathForObject(
                    pointerToSheetState,
                    effectiveSequenceVariant,
                    this.address.objectKey,
                  )

            const mergedTrackMap = mergeSequenceTrackMaps(
              defaultTrackIdByPropPath,
              variantTrackIdByPropPath,
              effectiveSequenceVariant,
            )

            const unsequencedPropPaths =
              effectiveSequenceVariant === DEFAULT_SEQUENCE_VARIANT
                ? undefined
                : valUnsequencedPropPathsForObject(
                    pointerToSheetState,
                    effectiveSequenceVariant,
                    this.address.objectKey,
                  )
            const unsequencedPropPathSet = unsequencedPropPaths
              ? new Set(unsequencedPropPaths)
              : undefined

            if (Object.keys(mergedTrackMap).length === 0) {
              return emptyArray as $IntentionalAny
            }

            const arrayOfIds: Array<{
              pathToProp: PathToProp
              trackId: SequenceTrackId
              trackVariant: SequenceVariantId
            }> = []

            const objectConfig = val(this.configPointer)

            for (const [pathToPropInString, effectiveTrack] of Object.entries(
              mergedTrackMap,
            )) {
              if (!effectiveTrack) continue
              if (
                unsequencedPropPathSet?.has(
                  pathToPropInString as PathToProp_Encoded,
                )
              ) {
                continue
              }
              const {trackId, trackVariant} = effectiveTrack
              const pathToProp = parsePathToProp(pathToPropInString)
              if (!pathToProp) continue

              if (this.isNonSequencablePropPath(pathToProp)) continue

              const propConfig = getPropConfigByPath(objectConfig, pathToProp)

              const isSequencable =
                propConfig && isPropConfSequencable(propConfig)

              if (!isSequencable) continue

              arrayOfIds.push({pathToProp, trackId, trackVariant})
            }

            const mapping = getOrderingOfPropTypeConfig(objectConfig)

            arrayOfIds.sort((a, b) => {
              const pathToPropA = a.pathToProp
              const pathToPropB = b.pathToProp

              const indexA = mapping.get(JSON.stringify(pathToPropA))!
              const indexB = mapping.get(JSON.stringify(pathToPropB))!

              if (indexA > indexB) {
                return 1
              }

              return -1
            })

            if (arrayOfIds.length === 0) {
              return emptyArray as $IntentionalAny
            } else {
              return arrayOfIds
            }
          },
        ),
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
        prism(() => {
          const arr = val(this.getArrayOfValidSequenceTracks(sequenceVariant))
          let map = {}

          for (const {pathToProp, trackId} of arr) {
            set(map, pathToProp, trackId)
          }

          return map
        }),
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
          const staticOverrides = val(this.getStaticValues(sequenceVariant))
          const arrayOfValidSequenceTracks = val(
            this.getArrayOfValidSequenceTracks(sequenceVariant),
          )

          const staticButNotSequencedOverrides = merge(
            cloneDeep(val(this.getSharedStaticValues())),
            cloneDeep(staticOverrides),
          )

          for (const {pathToProp} of arrayOfValidSequenceTracks) {
            unset(staticButNotSequencedOverrides, pathToProp)
            // also unset the parent if it's empty, and so on
            let parentPath = pathToProp.slice(0, -1)
            while (parentPath.length > 0) {
              const parentValue = getDeep(
                staticButNotSequencedOverrides,
                parentPath,
              )
              if (!isObjectEmpty(parentValue)) break
              unset(staticButNotSequencedOverrides, parentPath)
              parentPath = parentPath.slice(0, -1)
            }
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

function parsePathToProp(
  pathToPropInString: string,
): undefined | Array<string | number> {
  try {
    const pathToProp = JSON.parse(pathToPropInString)
    return pathToProp
  } catch (e) {
    logger.warn(
      `property ${JSON.stringify(
        pathToPropInString,
      )} cannot be parsed. Skipping.`,
    )
    return undefined
  }
}
