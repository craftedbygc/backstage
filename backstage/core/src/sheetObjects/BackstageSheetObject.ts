import {privateAPI, setPrivateAPI} from '@unseenco/backstage/privateAPIs'
import type {IProject} from '@unseenco/backstage/projects/BackstageProject'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type {SheetObjectAddress} from '@unseenco/backstage-shared/utils/addresses'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $FixMe,
  DeepPartialOfSerializableValue,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import type SheetObject from './SheetObject'
import type {
  UnknownShorthandCompoundProps,
  PropsValue,
} from '@unseenco/backstage/propTypes/internals'
import {compound} from '@unseenco/backstage/propTypes'
import {debounce} from 'lodash-es'
import type {DebouncedFunc} from 'lodash-es'
import type {IRafDriver} from '@unseenco/backstage/rafDrivers'
import {onChange} from '@unseenco/backstage/coreExportsShared'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {resolveShowPropsOfSources} from './resolveShowPropsOf'
import {
  mergeUnsanitizedObjectProps,
  setUnsanitizedObjectProps,
} from './unsanitizedObjectProps'
import type {
  TransientPropPath,
  StaticPropPath,
} from '@unseenco/backstage-shared/utils/transientPropPaths'

export type SheetObjectValuesChangeMeta = {
  /**
   * The sequence variant whose values are being applied.
   * This reflects the sheet's active sequence variant.
   */
  variant: SequenceVariantId
}

/** Public API for a Backstage.js sheet object (animated props and Studio integration). */
export interface ISheetObject<
  Props extends UnknownShorthandCompoundProps = UnknownShorthandCompoundProps,
> {
  /**
   * All Objects will have `object.type === 'Backstage_SheetObject_PublicAPI'`
   */
  readonly type: 'Backstage_SheetObject_PublicAPI'

  /**
   * The current values of the props.
   *
   * @example
   * Usage:
   * ```ts
   * const obj = sheet.object("obj", {x: 0})
   * console.log(obj.value.x) // prints 0 or the current numeric value
   * ```
   *
   * Future: Notice that if the user actually changes the Props config for one of the
   * properties, then this type can't be guaranteed accurrate.
   *  * Right now the user can't change prop configs, but we'll probably enable that
   *    functionality later via (`object.overrideConfig()`). We need to educate the
   *    user that they can't rely on static types to know the type of object.value.
   */
  readonly value: PropsValue<Props>

  /**
   * A Pointer to the props of the object.
   *
   * More documentation soon.
   */
  readonly props: Pointer<this['value']>

  /**
   * The instance of Sheet the Object belongs to
   */
  readonly sheet: ISheet

  /**
   * The Project the project belongs to
   */
  readonly project: IProject

  /**
   * An object representing the address of the Object
   */
  readonly address: SheetObjectAddress

  /**
   * Calls `fn` every time the value of the props change.
   *
   * @param fn - The callback is called every time the value of the props change, plus once at the beginning.
   * @param rafDriver - (optional) The `rafDriver` to use. Learn how to use `rafDriver`s [from the docs](https://backstage.unseen.co/docs/guide/manual/advanced#rafdrivers).
   * @returns an Unsubscribe function
   *
   * @example
   * Usage:
   * ```ts
   * const obj = sheet.object("Box", {position: {x: 0, y: 0}})
   * const div = document.getElementById("box")
   *
   * const unsubscribe = obj.onValuesChange((newValues, {variant}) => {
   *   div.style.left = newValues.position.x + 'px'
   *   div.style.top = newValues.position.y + 'px'
   *   console.log('Active variant:', variant)
   * })
   *
   * // you can call unsubscribe() to stop listening to changes
   * ```
   */
  onValuesChange(
    fn: (values: this['value'], meta: SheetObjectValuesChangeMeta) => void,
    rafDriver?: IRafDriver,
  ): VoidFn

  /**
   * Sets the initial value of the object. This value overrides the default
   * values defined in the prop types, but would itself be overridden if the user
   * overrides it in the UI with a static or animated value.
   *
   * @example
   * Usage:
   * ```ts
   * const obj = sheet.object("obj", {position: {x: 0, y: 0}})
   *
   * obj.value // {position: {x: 0, y: 0}}
   *
   * // here, we only override position.x
   * obj.initialValue = {position: {x: 2}}
   *
   * obj.value // {position: {x: 2, y: 0}}
   * ```
   */
  set initialValue(value: DeepPartialOfSerializableValue<this['value']>)

  /**
   * Show another object's props in this object's Studio details pane.
   * Runtime-only (not persisted). Edits and sequencing still target the
   * source objects. Pass `[]` to clear.
   *
   * @example
   * ```ts
   * const appearance = sheet.object('Appearance', {color: types.rgba()})
   * const box = sheet.object('Box', {x: 0})
   * box.showPropsOf([appearance])
   * ```
   */
  showPropsOf(objects: ISheetObject<any>[]): void

  /**
   * Returns the objects currently linked via {@link showPropsOf}.
   */
  getShowPropsOf(): ISheetObject<any>[]

  /**
   * Run `fn` once when this object instance is removed from its sheet
   * (`sheet.detachObject`, `sheet.unload`, `project.unloadSheet`). Use it to
   * drop `onValuesChange` subscriptions and other bindings you tied to the
   * object. Returns a function that cancels the listener.
   *
   * @example
   * ```ts
   * const unsubscribe = obj.onValuesChange(apply)
   * obj.onDetach(unsubscribe)
   * ```
   */
  onDetach(fn: () => void): VoidFn

  /**
   * Replace this object's prop config. Props removed from `config` disappear
   * from the Studio details pane; historic statics/tracks for those paths are
   * stripped. Same effect as `sheet.object(key, config, {reconfigure: true})`.
   */
  reconfigure(
    config: UnknownShorthandCompoundProps,
    opts?: {
      transient?: readonly TransientPropPath[]
      static?: readonly StaticPropPath[]
    },
  ): void

  /**
   * Add new props to this object's config. Existing props are preserved; only
   * the keys in `config` are added. Throws if a key already exists on the object.
   *
   * @example
   * ```ts
   * const obj = sheet.object('Box', {x: 0})
   * obj.addProps({y: 0})
   * // obj now has props x and y
   * ```
   */
  addProps(
    config: UnknownShorthandCompoundProps,
    opts?: {
      transient?: readonly TransientPropPath[]
      static?: readonly StaticPropPath[]
    },
  ): void
}

// Enabled for https://linear.app/backstage/issue/P-217/if-objvalue-is-read-make-sure-its-derivation-remains-hot-for-a-while
// Disable to test old behavior
const KEEP_HOT_FOR_MS: undefined | number = 5 * 1000

export default class BackstageSheetObject<
  Props extends UnknownShorthandCompoundProps = UnknownShorthandCompoundProps,
> implements ISheetObject<Props> {
  get type(): 'Backstage_SheetObject_PublicAPI' {
    return 'Backstage_SheetObject_PublicAPI'
  }
  private readonly _cache = new SimpleCache()
  /** @internal See https://linear.app/backstage/issue/P-217/if-objvalue-is-read-make-sure-its-derivation-remains-hot-for-a-while */
  private _keepHotUntapDebounce: undefined | DebouncedFunc<VoidFn> = undefined

  /**
   * @internal
   */
  constructor(internals: SheetObject) {
    setPrivateAPI(this, internals)
  }

  get props(): Pointer<this['value']> {
    return privateAPI(this).propsP as $FixMe
  }

  get sheet(): ISheet {
    return privateAPI(this).sheet.publicApi
  }

  get project(): IProject {
    return privateAPI(this).sheet.project.publicApi
  }

  get address(): SheetObjectAddress {
    return {...privateAPI(this).address}
  }

  private _valuesPrism(): Prism<this['value']> {
    return this._cache.get('_valuesPrism', () => {
      const sheetObject = privateAPI(this)
      const d: Prism<PropsValue<Props>> = prism(() => {
        return val(sheetObject.getValues().getValue()) as $FixMe
      })
      return d
    })
  }

  private _valuesWithVariantPrism(): Prism<{
    values: PropsValue<Props>
    variant: SequenceVariantId
  }> {
    return this._cache.get('_valuesWithVariantPrism', () => {
      const sheetObject = privateAPI(this)
      return prism(() => {
        return {
          values: val(sheetObject.getValues().getValue()) as $FixMe,
          variant: val(sheetObject.sheet.effectiveActiveSequenceVariantD),
        }
      })
    })
  }

  onValuesChange(
    fn: (values: this['value'], meta: SheetObjectValuesChangeMeta) => void,
    rafDriver?: IRafDriver,
  ): VoidFn {
    const unsubscribe = onChange(
      this._valuesWithVariantPrism(),
      ({values, variant}) => fn(values, {variant}),
      rafDriver,
    )
    // An object made in Studio comes and goes, so its factory doesn't have to
    // unsubscribe.
    const object = privateAPI(this)
    if (!object.sheet.factories.isMade(object.address.objectKey)) {
      return unsubscribe
    }
    const cancel = object.onDetach(unsubscribe)
    return () => {
      cancel()
      unsubscribe()
    }
  }

  // internal: Make the deviration keepHot if directly read
  get value(): PropsValue<Props> {
    const der = this._valuesPrism()
    if (KEEP_HOT_FOR_MS != null) {
      if (!der.isHot) {
        // prism not hot, so keep it hot and set up `_keepHotUntapDebounce`
        if (this._keepHotUntapDebounce != null) {
          // defensive checks
          if (process.env.NODE_ENV === 'development') {
            privateAPI(this)._logger.errorDev(
              '`sheet.value` keepHot debouncer is set, even though the derivation is not actually hot.',
            )
          }
          // "flush" calls the `untap()` for previous `.keepHot()`.
          // This is defensive, as this code path is also already an invariant.
          // We have to flush though to avoid calling keepHot a second time and introducing two or more debounce fns.
          this._keepHotUntapDebounce.flush()
        }

        const untap = der.keepHot()
        // add a debounced function, so we keep this hot for some period of time that this .value is being read
        this._keepHotUntapDebounce = debounce(() => {
          untap()
          this._keepHotUntapDebounce = undefined
        }, KEEP_HOT_FOR_MS)
      }

      if (this._keepHotUntapDebounce) {
        // we enabled this "keep hot" and need to keep refreshing the timer on the debounce
        // See https://linear.app/backstage/issue/P-217/if-objvalue-is-read-make-sure-its-derivation-remains-hot-for-a-while
        this._keepHotUntapDebounce()
      }
    }
    return der.getValue()
  }

  set initialValue(val: DeepPartialOfSerializableValue<this['value']>) {
    privateAPI(this).setInitialValue(val)
  }

  showPropsOf(objects: ISheetObject<any>[]): void {
    const host = privateAPI(this)
    host.template.setShowPropsOf(
      resolveShowPropsOfSources(host, objects, `object.showPropsOf()`),
    )
  }

  getShowPropsOf(): ISheetObject<any>[] {
    return privateAPI(this).template.showPropsOf.map(
      (object) => object.publicApi,
    )
  }

  onDetach(fn: () => void): VoidFn {
    return privateAPI(this).onDetach(fn)
  }

  reconfigure(
    config: UnknownShorthandCompoundProps,
    opts?: {
      transient?: readonly TransientPropPath[]
      static?: readonly StaticPropPath[]
    },
  ): void {
    const host = privateAPI(this)
    const sanitizedConfig = compound(config)
    host.template.reconfigure(sanitizedConfig)
    setUnsanitizedObjectProps(host, config)
    if (opts?.transient !== undefined) {
      host.template.setTransientPropPaths(opts.transient, sanitizedConfig)
    }
    if (opts?.static !== undefined) {
      host.template.setStaticPropPaths(opts.static, sanitizedConfig)
    }
  }

  addProps(
    config: UnknownShorthandCompoundProps,
    opts?: {
      transient?: readonly TransientPropPath[]
      static?: readonly StaticPropPath[]
    },
  ): void {
    const host = privateAPI(this)
    host.template.addProps(config)
    mergeUnsanitizedObjectProps(host, config)
    const mergedConfig = host.template.staticConfig
    if (opts?.transient !== undefined) {
      host.template.setTransientPropPaths(opts.transient, mergedConfig)
    }
    if (opts?.static !== undefined) {
      host.template.setStaticPropPaths(opts.static, mergedConfig)
    }
  }
}
