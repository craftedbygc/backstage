import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {SheetObjectAddress} from '@unseenco/backstage-shared/utils/addresses'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import {emptyObject} from '@unseenco/backstage-shared/utils'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $FixMe,
  $IntentionalAny,
  DeepPartialOfSerializableValue,
  SerializableMap,
  SerializableValue,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import type {
  PointerToPrismProvider,
  Prism,
  Pointer,
} from '@unseenco/backstage/dataverse'

import {
  Atom,
  getPointerParts,
  pointer,
  prism,
  val,
} from '@unseenco/backstage/dataverse'
import type SheetObjectTemplate from './SheetObjectTemplate'
import BackstageSheetObject from './BackstageSheetObject'
import getPropDefaultsOfSheetObject from './getPropDefaultsOfSheetObject'
import {
  createPlayedValuesPreparer,
  isPropSequenced,
} from './sheetObjectSequencedFull'
import type {IPlayedValuesReader} from './sheetObjectSequencedFull'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import removePathFromObject from '@unseenco/backstage-shared/utils/removePathFromObject'
import setDeepImmutable from '@unseenco/backstage-shared/utils/setDeepImmutable'
import {mergeOverrides} from '@unseenco/backstage-shared/utils/mergeOverrides'
import type {ILogger} from '@unseenco/backstage-shared/logger'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {onChange} from '@unseenco/backstage/coreExportsShared'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import OwnedListeners from '@unseenco/backstage/utils/OwnedListeners'

/**
 * Internally, the sheet's actual configured value is not a specific type, since we
 * can change the prop config at will, as such this is an alias of {@link SerializableMap}.
 *
 * TODO: Incorporate this knowledge into SheetObject & TemplateSheetObject
 */
type SheetObjectPropsValue = SerializableMap

type ILayers = {
  /** What the page set with `object.initialValue`. */
  initial: SerializableMap
  /** Values of props with `persist: false`. Cleared on refresh. */
  session: SerializableMap
  /**
   * What a visitor of the page chose with `@unseenco/backstage/controls`. On
   * top of keyframes and session overrides, and never saved.
   */
  visitor: SerializableMap
  /** What a remote editor window sends. See `internal/RemoteSync.ts`. */
  remote: SerializableMap
}

const noLayers: ILayers = {
  initial: emptyObject,
  session: emptyObject,
  visitor: emptyObject,
  remote: emptyObject,
}

/**
 * An object on a sheet consisting of zero or more properties which can
 * be overridden statically or overridden by being sequenced.
 *
 * Note that this cannot be generic over `Props`, since the user is
 * able to change prop configs for the sheet object's properties.
 */
export default class SheetObject implements PointerToPrismProvider {
  get type(): 'Backstage_SheetObject' {
    return 'Backstage_SheetObject'
  }
  readonly $$isPointerToPrismProvider: true = true
  readonly address: SheetObjectAddress
  readonly publicApi: BackstageSheetObject
  /** What the page listens to this object with. They end when it's removed from its sheet. */
  readonly listeners = new OwnedListeners()
  /** The values that are set on this instance and never saved, one map per layer. */
  private readonly _layers = new Atom<ILayers>(noLayers)
  private readonly _cache = new SimpleCache()
  private _lazyLogger: ILogger | undefined

  /** Made when something is logged: a logger is a dozen functions, and most objects never log. */
  get _logger(): ILogger {
    return (this._lazyLogger ??= this.sheet._logger.named(
      'SheetObject',
      this.template.address.objectKey,
    ))
  }

  constructor(
    readonly sheet: Sheet,
    readonly template: SheetObjectTemplate,
    readonly nativeObject: unknown,
  ) {
    this.address = {
      ...template.address,
      sheetInstanceId: sheet.address.sheetInstanceId,
    }

    this.publicApi = new BackstageSheetObject(this)
  }

  /**
   * All the values, layered from the defaults up to a remote override. The object it returns stays the same until one
   * of them changes, and so do the objects in it.
   *
   * Notes on performance: this runs on every frame for every object that plays, so it's a single prism that reads
   * plain values, and only makes new objects for the compounds that changed. Don't split it up into a prism or an atom
   * per layer or per prop: they cost more than the values do.
   *
   * @param isForPosition - Leaves out turning the object to what it looks at.
   * Use it to read where an object is that another one looks at: the two could
   * be looking at each other.
   */
  getValues(isForPosition = false): Prism<SheetObjectPropsValue> {
    if (isForPosition) {
      return (this._valuesForPositionD ??= this._createValuesPrism(true))
    }
    return (this._valuesD ??= this._createValuesPrism(false))
  }

  private _valuesD: Prism<SheetObjectPropsValue> | undefined
  private _valuesForPositionD: Prism<SheetObjectPropsValue> | undefined
  private _unsequencedValuesD: Prism<SheetObjectPropsValue> | undefined
  private _valuesBelowSequencesD: Prism<SheetObjectPropsValue> | undefined

  private _createValuesPrism(isForPosition: boolean) {
    const belowD = this._getValuesBelowSequences()
    let preparePlayed = (): IPlayedValuesReader | undefined => undefined
    if (!isBackstageLiteMode()) {
      preparePlayed = createPlayedValuesPreparer(this, isForPosition)
    }

    // Everything that only changes with an edit or a call, in a prism of its own. The one below runs on every frame, so
    // it should have as few dependencies as it can.
    let last:
      | undefined
      | {
          below: SheetObjectPropsValue
          copyOfBelow: SheetObjectPropsValue
          readPlayed: IPlayedValuesReader | undefined
          over: ILayers
        }
    const layersD = prism(() => {
      const below = belowD.getValue()
      const readPlayed = preparePlayed()
      const over = val(this._layers.pointer)
      if (
        below === last?.below &&
        readPlayed === last.readPlayed &&
        over === last.over
      ) {
        return last
      }
      return (last = {
        below,
        // Pages get the values, and may write to them, while later values are based on `below`, which can even be the
        // defaults that all instances share. So this is what they get if there is nothing on top.
        copyOfBelow: below === last?.below ? last.copyOfBelow : {...below},
        readPlayed,
        over,
      })
    })
    return prism(() => {
      const {below, copyOfBelow, readPlayed, over} = layersD.getValue()
      const values = this._putOver(readPlayed ? readPlayed(below) : below, over)
      return values === below ? copyOfBelow : values
    })
  }

  /** The values without any sequence: everything but keyframes and clips. */
  getUnsequencedValues(): Prism<SheetObjectPropsValue> {
    return (this._unsequencedValuesD ??= prism(() =>
      this._putOver(
        this._getValuesBelowSequences().getValue(),
        val(this._layers.pointer),
      ),
    ))
  }

  /** Defaults, then `initialValue`, then what is saved. */
  private _getValuesBelowSequences(): Prism<SheetObjectPropsValue> {
    return (this._valuesBelowSequencesD ??= prism(() =>
      this._merge(
        this._merge(
          getPropDefaultsOfSheetObject(val(this.template.configPointer)),
          val(this._layers.pointer).initial,
          '_initialMergeCache',
        ),
        val(this.template.getSavedValues(this._getVariantOfStatics())),
      ),
    ))
  }

  /** The variant whose static values this object shows. */
  private _getVariantOfStatics() {
    return isSheetPropsObjectKey(this.address.objectKey)
      ? DEFAULT_SEQUENCE_VARIANT
      : val(this.sheet.effectiveActiveSequenceVariantD)
  }

  /** Puts the layers that go over the sequenced values over `values`. */
  private _putOver(
    values: SheetObjectPropsValue,
    {session, visitor, remote}: ILayers,
  ): SheetObjectPropsValue {
    return this._merge(
      this._merge(this._merge(values, session), visitor),
      remote,
    )
  }

  private _mergeCache: WeakMap<object, object> | undefined
  /** A new one for each `initialValue`: the page may write to the object it set, and set it again. */
  private _initialMergeCache: WeakMap<object, object> | undefined

  private _merge(
    base: SheetObjectPropsValue,
    override: SheetObjectPropsValue,
    cache: '_mergeCache' | '_initialMergeCache' = '_mergeCache',
  ): SheetObjectPropsValue {
    if (override === emptyObject) return base
    return deepMergeWithCache(base, override, (this[cache] ??= new WeakMap()))
  }

  getValueByPointer<T extends SerializableValue>(pointer: Pointer<T>): T {
    const {path} = getPointerParts(pointer)
    return getDeep(val(this.getValues()), path) as T
  }

  pointerToPrism<P>(pointer: Pointer<P>): Prism<P> {
    const {path} = getPointerParts(pointer)
    const valuesD = this.getValues()
    return prism(() => getDeep(valuesD.getValue(), path) as P)
  }

  get propsP(): Pointer<SheetObjectPropsValue> {
    return this._cache.get('propsP', () =>
      pointer<{props: {}}>({root: this, path: []}),
    ) as $FixMe
  }

  validateValue(
    pointer: Pointer<SheetObjectPropsValue>,
    value: DeepPartialOfSerializableValue<SheetObjectPropsValue>,
  ) {
    // @todo
  }

  setInitialValue(val: DeepPartialOfSerializableValue<SheetObjectPropsValue>) {
    this.validateValue(this.propsP, val)
    this._initialMergeCache = undefined
    this._setLayer('initial', val as SerializableMap)
  }

  setSessionOverride(path: PathToProp, value: unknown): void {
    this._setInLayer('session', path, value)
  }

  unsetSessionOverride(path: PathToProp): void {
    this._unsetInLayer('session', path)
  }

  get visitorValuesP(): Pointer<SerializableMap> {
    return this._layers.pointer.visitor
  }

  /** @returns Whether the prop takes this value. */
  setVisitorValue(path: PathToProp, value: unknown): boolean {
    return this._setInLayer('visitor', path, value)
  }

  /** The value an unsequenced prop has without the visitor. */
  getValueWithoutVisitor(path: PathToProp): unknown {
    return (
      getDeep(this._layers.get().session, path) ??
      getDeep(this._getValuesBelowSequences().getValue(), path)
    )
  }

  /**
   * Studio calls this for every prop it edits: a visitor's value left on top
   * would hide the edit.
   */
  unsetVisitorValue(path: PathToProp): void {
    if (getDeep(this._layers.get().visitor, path) === undefined) return
    this._unsetInLayer('visitor', path)
  }

  private _setLayer(layer: keyof ILayers, values: SerializableMap): void {
    this._layers.set({...this._layers.get(), [layer]: values})
  }

  private _setInLayer(
    layer: keyof ILayers,
    path: PathToProp,
    value: unknown,
  ): boolean {
    const propConfig = getPropConfigByPath(this.template.staticConfig, path)
    const sanitized = propConfig?.deserializeAndSanitize(value)
    if (sanitized === undefined) return false

    this._setLayer(
      layer,
      setDeepImmutable(this._layers.get()[layer], path, sanitized),
    )
    return true
  }

  private _unsetInLayer(layer: keyof ILayers, path: PathToProp): void {
    const next = mergeOverrides(this._layers.get()[layer], undefined)
    removePathFromObject(next, path)
    this._setLayer(layer, next)
  }

  /** Whether the saved state has a value for the prop, not counting keyframes. */
  isPropOverridden(path: PathToProp): boolean {
    return [
      this.template.getStaticValues(this._getVariantOfStatics()),
      this.template.getSharedStaticValues(),
      this.template.getAhistoricStaticValues(),
    ].some((layer) => getDeep(layer.getValue(), path) !== undefined)
  }

  /** Whether keyframes or an animation clip play the prop. */
  isPropSequenced(path: PathToProp): boolean {
    if (!isBackstageLiteMode()) return isPropSequenced(this, path)
    return false
  }

  /**
   * Internal: called by `RemoteSync` when a value update for this object
   * arrives from a remote editor window. Not exposed on the public API.
   */
  setRemoteOverride(val: SheetObjectPropsValue) {
    this._setLayer('remote', val)
  }

  /**
   * Internal: `onChange()` for `controls.ts`, which can't import core. It is a
   * bundle of its own that serves core and core-lite. The listener isn't one of
   * the object's own: it may be about several objects.
   */
  onPrismChange<T>(prism: Prism<T>, fn: (value: T) => void): VoidFn {
    return onChange(prism, fn as $IntentionalAny)
  }

  /**
   * Internal: used by `RemoteSync` to subscribe to this object's fully
   * merged value (identical to what `BackstageSheetObject.onValuesChange()`
   * exposes publicly), so it can be broadcast to remote listener windows.
   */
  onFinalValueChange(fn: (values: SheetObjectPropsValue) => void): VoidFn {
    return onChange(this.getValues(), fn)
  }

  private _detachListeners: Set<() => void> | undefined

  /**
   * Internal: called once when this instance is removed from its sheet
   * (`sheet.detachObject`, `sheet.unload`, `project.unloadSheet`). Integrations
   * such as `@unseenco/backstage/threejs` use it to drop their subscriptions
   * and registry entries. Listeners added after detach never fire.
   */
  onDetach(fn: () => void): VoidFn {
    if (!this._detachListeners) this._detachListeners = new Set()
    const listeners = this._detachListeners
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }

  /** Internal: called by `Sheet.deleteObject`. */
  _notifyDetached(): void {
    this.template._onInstanceDetached()
    this.listeners.end()
    const listeners = this._detachListeners
    if (!listeners) return
    this._detachListeners = undefined
    for (const fn of listeners) {
      try {
        fn()
      } catch (error) {
        this._logger.errorDev('onDetach listener threw', {error})
      }
    }
  }
}
