import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {SheetObjectAddress} from '@unseenco/backstage-shared/utils/addresses'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $FixMe,
  $IntentionalAny,
  DeepPartialOfSerializableValue,
  SerializableMap,
  SerializableValue,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import {valToAtom} from '@unseenco/backstage-shared/utils/valToAtom'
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
import {
  isPropSequenced,
  mergeSequencedValuesIntoFinal,
} from './sheetObjectSequencedFull'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import removePathFromObject from '@unseenco/backstage-shared/utils/removePathFromObject'
import setDeepImmutable from '@unseenco/backstage-shared/utils/setDeepImmutable'
import {cloneDeep} from 'lodash-es'
import type {ILogger} from '@unseenco/backstage-shared/logger'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {onChange} from '@unseenco/backstage/coreExportsShared'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'

/**
 * Internally, the sheet's actual configured value is not a specific type, since we
 * can change the prop config at will, as such this is an alias of {@link SerializableMap}.
 *
 * TODO: Incorporate this knowledge into SheetObject & TemplateSheetObject
 */
type SheetObjectPropsValue = SerializableMap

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
  private readonly _initialValue = new Atom<SheetObjectPropsValue>({})
  /**
   * Highest-priority override layer, written to by `RemoteSync` when a value
   * update arrives from a remote editor window (see `internal/RemoteSync.ts`).
   * Empty (`{}`) unless a remote editor is actually connected, so it's a
   * no-op merge for every app that never uses the remote-sync feature.
   */
  private readonly _remoteOverride = new Atom<SheetObjectPropsValue>({})
  /**
   * Session-only overrides for props with `persist: false`. Not written to
   * persisted project state and cleared on refresh.
   */
  private readonly _sessionOverrides = new Atom<SerializableMap>({})
  /**
   * What a visitor of the page chose with `@unseenco/backstage/controls`. On
   * top of keyframes and session overrides, and never saved.
   */
  private readonly _visitorValues = new Atom<SerializableMap>({})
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
   * @param isForPosition - Leaves out turning the object to what it looks at.
   * Use it to read where an object is that another one looks at: the two could
   * be looking at each other.
   */
  getValues(isForPosition = false): Prism<Pointer<SheetObjectPropsValue>> {
    // Cache the prism because only one is needed per SheetObject.
    // Also, if `onValuesChange()` is unsubscribed from, this prism will go cold
    // and free its resources. So it's no problem to still keep it on the cache.
    return this._cache.get(isForPosition ? 'valuesForPosition' : 'values', () =>
      prism(() => {
        /**
         * The final value is a deep-merge of defaults + initial + static + sequenced values.
         * We calculate each of those separately, and deep merge them one-by-one until
         * we get the final value.
         *
         * Notes on performance: This prism _will_ recalculate every time any value of any prop changes,
         * including nested props. In other words, if foo.bar.baz changes, this prism will recalculate. Even more,
         * if boo.bar.baz is sequenced and the sequence is playing, this prism will recalculate on every frame.
         * This might sound inefficient, but we have a few tricks to make it fast:
         *
         * First, on each recalculation, most of the prisms that this prism depends on will not have changed,
         * and so reading them is cheap. For example, if foo.bar.baz changed due to being sequenced, but
         * foo.bar2 hasn't because it is static, reading foo.bar2 will be cheap.
         *
         * Secondly, as we deep merge each layer, we use a cache to avoid recalculating the same merge over and over.
         *
         * Third, we have sorted our layers in the order of how likely they are to change. For example, sequenced
         * values are likely to change on each frame, so they're layerd on last. Static values seldom change,
         * and default values almost never do, so they're layered on first.
         *
         * All of this means that most the work of this prism is done on the very first calculation, and subsequent
         * recalculations are cheap.
         *
         * Question: What about object.initialValue which _could_ change on every frame, but isn't layerd on last?
         * Answer: initialValue is seldom used. So this won't
         * affect the majority of use cases. And in case it _is_ used, it's better for us to implement an alternative
         * to `object.getValues()` that does not layer initialValue (and also skips defaultValue too).
         */

        const withStatics = val(this._getLayersBelowSequences())

        /**
         * The final values (all layers merged together) will be put inside this variable
         */
        let final = withStatics

        if (!isBackstageLiteMode()) {
          const withSeqsCache = prism.memo(
            'withSeqsCache',
            () => new WeakMap(),
            [],
          )
          final = mergeSequencedValuesIntoFinal(
            this,
            final,
            withSeqsCache,
            isForPosition,
          )
        }

        final = this._withOverrides(final)

        // Finally, we wrap the final value in an atom, so we can return a pointer to it.
        const a = valToAtom<SheetObjectPropsValue>('finalAtom', final)

        // Since we only return a pointer, the value cannot be mutated from outside of this prism.
        return a.pointer
      }),
    )
  }

  /** The values without any sequence: everything but keyframes and clips. */
  getUnsequencedValues(): Prism<SheetObjectPropsValue> {
    return this._cache.get('getUnsequencedValues()', () =>
      prism(() => this._withOverrides(val(this._getLayersBelowSequences()))),
    )
  }

  private _getLayersBelowSequences(): Prism<SheetObjectPropsValue> {
    return this._cache.get('_getLayersBelowSequences()', () =>
      prism(() => {
        /**
         * The lowest layer is the default value of the root prop. Since an object's config
         * _could_ change, we read it as a prism. Otherwise, we could have just `getDefaultsOfPropTypeConfig(this.template.staticConfig)`.
         *
         * Note: If studio is not present, there is no known use-case for the config of an object to change on the fly, so
         * we could read this value statically.
         */
        const defaults = val(this.template.getDefaultValues())

        /**
         * The second layer is the initialValue, which is what the user sets with `sheetObject.initialValue = someValue`.
         */
        const initial = val(this._initialValue.pointer)

        /**
         * For each deep-merge, we need a separate WeakMap to cache the result of the merge. See {@link deepMergeWithCache}
         * to learn how that works.
         *
         * Here we use a `prism.memo()` so we can re-use our cache.
         */
        const withInitialCache = prism.memo(
          'withInitialCache',
          () => new WeakMap(),
          [],
        )

        // deep-merge the defaultValues with the initialValues.
        const withInitial = deepMergeWithCache(
          defaults,
          initial,
          withInitialCache,
        )

        /**
         * The third layer are the ahistoric static values — set via non-undoable
         * transactions. These are persisted but never recorded in undo history.
         * They are overridden by the shared and historic static values (the next layers), so
         * any value explicitly set through the normal transaction API will always win.
         */
        const ahistoricStatics = val(this.template.getAhistoricStaticValues())

        const withAhistoricStaticsCache = prism.memo(
          'withAhistoricStatics',
          () => new WeakMap(),
          [],
        )

        const withAhistoricStatics = deepMergeWithCache(
          withInitial,
          ahistoricStatics,
          withAhistoricStaticsCache,
        )

        /**
         * Then the values of the shared object this one is linked to with the `shared` option, if any.
         * They are the same on every sheet, and this sheet's own static values override them.
         */
        const sharedStatics = val(this.template.getSharedStaticValues())

        const withSharedStaticsCache = prism.memo(
          'withSharedStatics',
          () => new WeakMap(),
          [],
        )

        const withSharedStatics = deepMergeWithCache(
          withAhistoricStatics,
          sharedStatics,
          withSharedStaticsCache,
        )

        /**
         * The next layer are the (historic) static values. Since these are (currently) commnon to all instances
         * of the same SheetObject, we can read it from the template.
         */
        const statics = val(this._getStaticValuesOfVariant())

        // Similar to above, we need a separate but stable WeakMap to cache the result of merging the static values
        const withStaticsCache = prism.memo(
          'withStatics',
          () => new WeakMap(),
          [],
        )

        // deep-merge the static values with the previous layer
        const withStatics = deepMergeWithCache(
          withSharedStatics,
          statics,
          withStaticsCache,
        )

        return withStatics
      }),
    )
  }

  /** The static values that this sheet saves, for the variant it shows. */
  private _getStaticValuesOfVariant(): Prism<SerializableMap> {
    return this.template.getStaticValues(
      isSheetPropsObjectKey(this.address.objectKey)
        ? DEFAULT_SEQUENCE_VARIANT
        : val(this.sheet.effectiveActiveSequenceVariantD),
    )
  }

  /** The layers that go over the sequenced values. Call it in a prism. */
  private _withOverrides(values: SheetObjectPropsValue): SheetObjectPropsValue {
    const sessionOverrides = val(this._sessionOverrides.pointer)
    const withSessionOverridesCache = prism.memo(
      'withSessionOverridesCache',
      () => new WeakMap(),
      [],
    )
    const withSession = deepMergeWithCache(
      values,
      sessionOverrides,
      withSessionOverridesCache,
    )

    const withVisitorValues = deepMergeWithCache(
      withSession,
      val(this._visitorValues.pointer),
      prism.memo('withVisitorValuesCache', () => new WeakMap(), []),
    )

    /**
     * The highest-priority layer is a remote override, set by `RemoteSync`
     * when this object's value is being driven by a remote editor window.
     * It's `{}` (a no-op merge) unless that's actually happening.
     */
    const remoteOverride = val(this._remoteOverride.pointer)
    const withRemoteOverrideCache = prism.memo(
      'withRemoteOverrideCache',
      () => new WeakMap(),
      [],
    )
    return deepMergeWithCache(
      withVisitorValues,
      remoteOverride,
      withRemoteOverrideCache,
    )
  }

  getValueByPointer<T extends SerializableValue>(pointer: Pointer<T>): T {
    const allValuesP = val(this.getValues())
    const {path} = getPointerParts(pointer)

    return val(
      pointerDeep(allValuesP as $FixMe, path),
    ) as SerializableValue as T
  }

  pointerToPrism<P>(pointer: Pointer<P>): Prism<P> {
    const {path} = getPointerParts(pointer)
    /**
     * @remarks
     * TODO perf: Too much indirection here.
     */
    return prism(() => {
      const allValuesP = val(this.getValues())
      return val(pointerDeep(allValuesP as $FixMe, path)) as SerializableMap
    }) as $IntentionalAny as Prism<P>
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
    this._initialValue.set(val)
  }

  setSessionOverride(path: PathToProp, value: unknown): void {
    this._setInLayer(this._sessionOverrides, path, value)
  }

  unsetSessionOverride(path: PathToProp): void {
    this._unsetInLayer(this._sessionOverrides, path)
  }

  get visitorValuesP(): Pointer<SerializableMap> {
    return this._visitorValues.pointer
  }

  /** @returns Whether the prop takes this value. */
  setVisitorValue(path: PathToProp, value: unknown): boolean {
    return this._setInLayer(this._visitorValues, path, value)
  }

  /** The value an unsequenced prop has without the visitor. */
  getValueWithoutVisitor(path: PathToProp): unknown {
    return (
      getDeep(this._sessionOverrides.get(), path) ??
      getDeep(this._getLayersBelowSequences().getValue(), path)
    )
  }

  /**
   * Studio calls this for every prop it edits: a visitor's value left on top
   * would hide the edit.
   */
  unsetVisitorValue(path: PathToProp): void {
    if (getDeep(this._visitorValues.get(), path) === undefined) return
    this._unsetInLayer(this._visitorValues, path)
  }

  private _setInLayer(
    layer: Atom<SerializableMap>,
    path: PathToProp,
    value: unknown,
  ): boolean {
    const propConfig = getPropConfigByPath(this.template.staticConfig, path)
    const sanitized = propConfig?.deserializeAndSanitize(value)
    if (sanitized === undefined) return false

    layer.set(setDeepImmutable(layer.get(), path, sanitized))
    return true
  }

  private _unsetInLayer(layer: Atom<SerializableMap>, path: PathToProp): void {
    const next = cloneDeep(layer.get())
    removePathFromObject(next, path)
    layer.set(next)
  }

  /** Whether the saved state has a value for the prop, not counting keyframes. */
  isPropOverridden(path: PathToProp): boolean {
    return [
      this._getStaticValuesOfVariant(),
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
    this._remoteOverride.set(val)
  }

  /**
   * Internal: `onChange()` for `controls.ts`, which can't import core. It is a
   * bundle of its own that serves core and core-lite.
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
    return onChange(
      prism(() => val(this.getValues().getValue())),
      fn,
    )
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
