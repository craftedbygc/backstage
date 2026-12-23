import type {CreatedObjectState} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {UnknownShorthandCompoundProps} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {ISheetObject} from '@unseenco/backstage/sheetObjects/BackstageSheetObject'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {Atom, pointerToPrism, val} from '@unseenco/backstage/dataverse'
import {notify} from '@unseenco/backstage-shared/notify'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'

/** What {@link ISheet.factory} passes to its callback. */
export type SheetFactoryContext = {
  /** The key to give the object: `sheet.object(key, …)`. */
  key: string
  /** The sheet to make it on. */
  sheet: ISheet
}

/** The objects made in Studio with one factory. See {@link ISheet.factory}. */
export interface ISheetFactory<
  Props extends UnknownShorthandCompoundProps = $IntentionalAny,
> {
  readonly name: string
  /**
   * The objects made with this factory that are on the page now, in the order
   * they were made. A new array when it changes.
   */
  readonly objects: readonly ISheetObject<Props>[]
  /**
   * Calls `fn` with the objects now, and again whenever one is added or
   * removed. Returns a function that stops it.
   */
  onChange(fn: (objects: readonly ISheetObject<Props>[]) => void): VoidFn
  /**
   * Unregisters the factory and removes its objects from the page. What is
   * saved of them is kept, so they return when it's registered again.
   */
  dispose(): void
}

type Create = (context: SheetFactoryContext) => void | (() => void)

type Factory = {
  name: string
  create: Create
  objects: readonly ISheetObject[]
  listeners: Set<(objects: readonly ISheetObject[]) => void>
  publicApi: ISheetFactory
}

type MadeObject = {factory: Factory; object: SheetObject}

type CreatedObjects = Partial<Record<string, CreatedObjectState>>

/** What Studio shows about a sheet's factories. */
export type SheetFactoriesStatus = {
  /** The names of the registered factories. */
  names: readonly string[]
  /** The keys of the objects on the page that a factory made. */
  made: readonly string[]
  /** The keys of the objects whose factory threw, or didn't make them. */
  failed: readonly string[]
}

const warn = (message: string) => {
  if (process.env.NODE_ENV !== 'production') console.warn(message)
}

/**
 * Makes the objects in the sheet's `createdObjects` list with the factories
 * the code registered, and removes the ones that leave the list. Whatever
 * changes the list (undo, a remote version, an agent's preview) needs no code
 * of its own.
 */
export default class SheetFactories {
  private readonly _factories = new Map<string, Factory>()
  private readonly _made = new Map<string, MadeObject>()
  /**
   * Keys on the list to leave alone until their entry changes or their
   * factory is registered again: the code has its own object there or detached
   * this one, or the factory failed.
   */
  private readonly _skipped = new Map<
    string,
    {factoryName: string; failed: boolean}
  >()
  /** The key a factory is making an object for right now. */
  private _making: string | undefined
  private _isRemoving = false
  private _stopWatching: VoidFn | undefined
  private readonly _status = new Atom<SheetFactoriesStatus>({
    names: [],
    made: [],
    failed: [],
  })
  readonly statusP = this._status.pointer

  constructor(private readonly _sheet: Sheet) {}

  private get _listP() {
    const {project, address} = this._sheet
    return project.pointers.historic.sheetsById[address.sheetId].createdObjects
  }

  register(name: string, create: Create): ISheetFactory {
    let factory = this._factories.get(name)
    if (factory) {
      // Hot reload: what the old code made goes, the handle stays.
      this._removeObjectsOf(factory)
      factory.create = create
    } else {
      factory = this._newFactory(name, create)
      this._factories.set(name, factory)
    }

    if (this._stopWatching) {
      this._reconcile()
    } else {
      this._stopWatching = pointerToPrism(this._listP).onChange(
        getCoreTicker(),
        () => this._reconcile(),
      )
      this._reconcile()
    }
    return factory.publicApi
  }

  private _newFactory(name: string, create: Create): Factory {
    const factory: Factory = {
      name,
      create,
      objects: [],
      listeners: new Set(),
      publicApi: {
        name,
        get objects() {
          return factory.objects
        },
        onChange: (fn) => {
          const listener = (objects: readonly ISheetObject[]) => fn(objects)
          factory.listeners.add(listener)
          listener(factory.objects)
          return () => {
            factory.listeners.delete(listener)
          }
        },
        dispose: () => {
          if (this._factories.get(name) !== factory) return
          this._removeObjectsOf(factory)
          this._publish()
          this._factories.delete(name)
          this._publish()
        },
      },
    }
    return factory
  }

  /** Called when the sheet is unloaded. */
  dispose(): void {
    this._stopWatching?.()
    this._stopWatching = undefined
    const factories = [...this._factories.values()]
    for (const factory of factories) this._removeObjectsOf(factory)
    this._publish()
    this._factories.clear()
    this._skipped.clear()
    this._status.set({names: [], made: [], failed: []})
  }

  /** Whether a factory made this object, or is making it. */
  isMade(objectKey: string): boolean {
    return this._making === objectKey || this._made.has(objectKey)
  }

  /**
   * Called for each `sheet.object()`. When the code makes an object of its own
   * under the key of a created one, the code's wins.
   */
  onObjectCall(objectKey: string, reconfigure: boolean): void {
    if (reconfigure || this._making === objectKey) return
    const made = this._made.get(objectKey)
    if (!made) return
    this._remove(objectKey)
    this._skip(objectKey, made.factory.name)
    this._publish()
  }

  private _skip(objectKey: string, factoryName: string) {
    this._skipped.set(objectKey, {factoryName, failed: false})
    notify.warning(
      `Two objects are called "${objectKey}"`,
      `The one from your code is used, and the one made in Studio with the ` +
        `"${factoryName}" factory is left out. They share their saved values.\n\n` +
        `To fix this, rename the object in your code. The one made in Studio then ` +
        `comes back, and can be deleted there.`,
    )
  }

  private _reconcile(): void {
    const list: CreatedObjects = val(this._listP) ?? {}

    for (const [key, {factory}] of [...this._made]) {
      if (list[key]?.factory !== factory.name) this._remove(key)
    }
    for (const [key, {factoryName}] of [...this._skipped]) {
      if (list[key]?.factory !== factoryName) this._skipped.delete(key)
    }
    for (const [key, entry] of Object.entries(list)) {
      const factory = entry && this._factories.get(entry.factory)
      // Without one, Studio lists the object as missing. Its values are kept.
      if (!factory || this._made.has(key) || this._skipped.has(key)) continue
      if (this._sheet.getObject(key as ObjectAddressKey)) {
        this._skip(key, factory.name)
      } else if (!this._make(key, factory)) {
        this._skipped.set(key, {factoryName: factory.name, failed: true})
      }
    }
    this._publish()
  }

  /** Returns whether it made the object. */
  private _make(key: string, factory: Factory): boolean {
    const getObject = () => this._sheet.getObject(key as ObjectAddressKey)
    const makingBefore = this._making
    this._making = key
    let cleanUp: unknown
    let error: unknown
    try {
      cleanUp = factory.create({key, sheet: this._sheet.publicApi})
    } catch (e) {
      error = e ?? new Error('Unknown error')
    } finally {
      this._making = makingBefore
    }

    const runCleanUp = () => {
      if (typeof cleanUp !== 'function') return
      try {
        cleanUp()
      } catch (e) {
        console.error(
          `The cleanup function of the "${factory.name}" factory threw for "${key}".`,
          e,
        )
      }
    }

    const object = getObject()
    if (error !== undefined || !object) {
      console.error(
        error !== undefined
          ? `The "${factory.name}" factory threw while making "${key}".`
          : `The "${factory.name}" factory didn't make an object for "${key}". Call sheet.object(key, …) with the key it's given, before it returns.`,
        ...(error !== undefined ? [error] : []),
      )
      if (object) this._deleteObject(key)
      runCleanUp()
      return false
    }

    if (typeof cleanUp !== 'function') {
      warn(
        `The "${factory.name}" factory ` +
          (typeof (cleanUp as $IntentionalAny)?.then === 'function'
            ? 'is async, so its cleanup function is ignored. Make it synchronous: add a placeholder, and load into that. '
            : "doesn't return a cleanup function. ") +
          `What it adds to the page stays there when "${key}" is deleted, undone or hot reloaded.`,
      )
    }
    object.onDetach(() => {
      this._made.delete(key)
      runCleanUp()
      if (this._isRemoving) return
      // The code detached it. It stays away until its entry changes.
      this._skipped.set(key, {factoryName: factory.name, failed: false})
      this._publish()
    })
    this._made.set(key, {factory, object})
    return true
  }

  private _removeObjectsOf(factory: Factory): void {
    for (const [key, made] of [...this._made]) {
      if (made.factory === factory) this._remove(key)
    }
    for (const [key, {factoryName}] of [...this._skipped]) {
      if (factoryName === factory.name) this._skipped.delete(key)
    }
  }

  private _remove(key: string): void {
    const wasRemoving = this._isRemoving
    this._isRemoving = true
    try {
      this._deleteObject(key)
    } finally {
      this._isRemoving = wasRemoving
    }
  }

  private _deleteObject(key: string): void {
    this._sheet.deleteObject(key as ObjectAddressKey)
    this._sheet.template.dropUnusedObjectTemplate(key as ObjectAddressKey)
  }

  /** Updates each factory's `objects`, calls its listeners, and tells Studio. */
  private _publish(): void {
    const order = Object.keys(val(this._listP) ?? {})
    const made = order.filter((key) => this._made.has(key))
    for (const factory of this._factories.values()) {
      const objects = made
        .map((key) => this._made.get(key)!)
        .filter((m) => m.factory === factory)
        .map((m) => m.object.publicApi)
      if (sameItems(objects, factory.objects)) continue
      factory.objects = objects
      for (const listener of [...factory.listeners]) listener(objects)
    }

    const status: SheetFactoriesStatus = {
      names: [...this._factories.keys()],
      made,
      failed: order.filter((key) => this._skipped.get(key)?.failed),
    }
    const before = this._status.get()
    if (
      !sameItems(status.names, before.names) ||
      !sameItems(status.made, before.made) ||
      !sameItems(status.failed, before.failed)
    ) {
      this._status.set(status)
    }
  }
}

const sameItems = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => v === b[i])
