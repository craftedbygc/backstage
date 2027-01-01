import type {
  Asset,
  File as FileAsset,
} from '@unseenco/backstage-shared/utils/assets'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import type {IStudio} from '@unseenco/backstage/studio/BackstageStudio'

/**
 * The control Studio shows for a prop type made with `types.custom()`. Wrap it
 * in {@link definePropEditor} to get types for `value` and `options`.
 */
export interface PropEditorDefinition<Value = any, Options extends {} = {}> {
  /** The name given to `types.custom()`. */
  type: string
  /**
   * `'row'`: in the prop's row, right of its label, 32px high. `'block'`: under
   * the label, as wide as the row and as tall as what you put in it. Default
   * `'row'`.
   */
  layout?: 'row' | 'block'
  /**
   * Renders the control into `node`, with any framework or none. Studio calls
   * it each time the control appears: in the Details panel, in a keyframe's
   * popover and in `studio.ui.renderProp()`. May return a cleanup function.
   */
  mount(
    context: PropEditorContext<Value, Options>,
  ): void | (() => void) | Promise<void | (() => void)>
}

/** What a prop editor's `mount` is given. */
export interface PropEditorContext<Value = any, Options extends {} = {}> {
  /** The element to render into. It is inside Studio, so Studio's tokens and `bs-*` classes work in it. */
  node: HTMLElement
  /** Reads and writes the prop. */
  prop: IEditedProp<Value>
  /** The `editorOptions` given to `types.custom()`. */
  options: Readonly<Partial<Options>>
  studio: IStudio
  /** Aborts when the control goes away: pass it to `addEventListener`, `fetch` and `prop.onChange`. */
  signal: AbortSignal
}

/** What a prop has now. */
export interface EditedPropValue<Value> {
  value: Value
  /**
   * Several objects are selected and their values differ. `value` is then the
   * first one's. Setting a value sets it on all of them.
   */
  mixed: boolean
}

/**
 * The prop a custom editor edits. Setting it does what Studio's own controls do:
 * a keyframe at the playhead if the prop is sequenced, else a static value, on
 * the variant that is shown.
 */
export interface IEditedProp<Value = any> extends Readonly<
  EditedPropValue<Value>
> {
  /** The prop's label, or its name if it has none. */
  readonly label: string
  /**
   * Calls `fn` now, and each time the value changes, wherever the change comes
   * from: this control, undo, the playhead or an agent. Returns a function that
   * stops it.
   */
  onChange(
    fn: (now: EditedPropValue<Value>) => void,
    opts?: {signal?: AbortSignal},
  ): VoidFn
  /** Shows a value while the person drags. Not an undo step: end it with `set()` or `discard()`. */
  scrub(value: Value): void
  /** Sets the value, as one undo step. */
  set(value: Value): void
  /** Ends a scrub and goes back to the value from before it. */
  discard(): void
  /**
   * Stores a file in the project's assets, for types that extend `types.file()`
   * or `types.image()`. Gives the id to set, or `null` if the person cancelled.
   */
  uploadAsset(file: File): Promise<string | null>
  /**
   * The URL of an asset, or `undefined` if none is picked, or while the project
   * loads: `onChange` calls again once it has.
   */
  getAssetUrl(asset: Asset | FileAsset): string | undefined
}

/**
 * Gives `value` and `options` their types in a prop editor's definition.
 *
 * @example
 * ```ts
 * import studio, {definePropEditor} from '@unseenco/backstage/studio'
 *
 * studio.extend({
 *   id: 'acme',
 *   propEditors: [
 *     definePropEditor<number>({
 *       type: 'acme/dial',
 *       mount({node, prop, signal}) {
 *         const input = document.createElement('input')
 *         input.type = 'range'
 *         input.max = '360'
 *         node.append(input)
 *         input.oninput = () => prop.scrub(input.valueAsNumber)
 *         input.onchange = () => prop.set(input.valueAsNumber)
 *         prop.onChange(({value}) => (input.value = String(value)), {signal})
 *       },
 *     }),
 *   ],
 * })
 * ```
 */
export function definePropEditor<Value = any, Options extends {} = {}>(
  definition: PropEditorDefinition<Value, Options>,
): PropEditorDefinition<Value, Options> {
  return definition
}
