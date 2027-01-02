import type {StudioTheme} from '@unseenco/backstage-shared/devServerProtocol'
import type {
  PaneAnchor,
  StudioLayout,
} from '@unseenco/backstage/studio/utils/studioLayout'
import type {
  IProject,
  IRafDriver,
  ISheet,
  ISheetObject,
  UnknownShorthandCompoundProps,
} from '@unseenco/backstage'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {prism} from '@unseenco/backstage/dataverse'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import type {EasePresetsOption} from '@unseenco/backstage/studio/easing/easePresets'
import type {IScrub} from '@unseenco/backstage/studio/Scrub'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {
  isSheetObjectPublicAPI,
  isSheetPublicAPI,
} from '@unseenco/backstage-shared/instanceTypes'
import {getOutlineSelection} from './selectors'
import {isPreviewWindow} from '@unseenco/backstage-shared/remoteEditorWindow'
import {
  recordEdits,
  sendEdits,
  sendScrub,
  sendSelection,
} from './devicePreview/sendEdits'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getStudio from './getStudio'
import {debounce} from 'lodash-es'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {
  disablePlayPauseKeyboardShortcut,
  enablePlayPauseKeyboardShortcut,
} from './UIRoot/useKeyboardShortcuts'
import {
  areKeyboardShortcutsEnabled,
  setKeyboardShortcutsEnabled,
} from './shortcuts/shortcuts'
import type BackstageSheetObject from '@unseenco/backstage/sheetObjects/BackstageSheetObject'
import type BackstageSheet from '@unseenco/backstage/sheets/BackstageSheet'
import type {__UNSTABLE_Project_OnDiskState} from '@unseenco/backstage'
import type {RemoteVersionsOption} from '@unseenco/backstage/studio/remoteVersions/types'
import type {PropEditorDefinition} from './propEditors/custom/propEditorDefinition'
import {addDetailsButtons} from './panels/DetailPanel/detailsButtons/detailsButtonsRegistry'
import type {
  DetailsButtonContext,
  DetailsButtons,
  SheetDetailsButtonContext,
} from './panels/DetailPanel/detailsButtons/detailsButtonsRegistry'

export interface ITransactionAPI {
  /**
   * Set the value of a prop by its pointer. If the prop is sequenced, the value
   * will be a keyframe at the current sequence position.
   *
   * @example
   * Usage:
   * ```ts
   * const obj = sheet.object("box", {x: 0, y: 0})
   * studio.transaction(({set}) => {
   *   // set a specific prop's value
   *   set(obj.props.x, 10) // New value is {x: 10, y: 0}
   *   // values are set partially
   *   set(obj.props, {y: 11}) // New value is {x: 10, y: 11}
   *
   *   // this will error, as there is no such prop as 'z'
   *   set(obj.props.z, 10)
   * })
   * ```
   * @param pointer - A Pointer, like object.props
   * @param value - The value to override the existing value. This is treated as a deep partial value.
   */
  set<V>(pointer: Pointer<V>, value: V): void
  /**
   * Unsets the value of a prop by its pointer.
   *
   * @example
   * Usage:
   * ```ts
   * const obj = sheet.object("box", {x: 0, y: 0})
   * studio.transaction(({unset}) => {
   *   // set props.x to its default value
   *   unset(obj.props.x)
   *   // set all props to their default value
   *   unset(obj.props)
   * })
   * ```
   * @param pointer - A pointer, like object.props
   */
  unset<V>(pointer: Pointer<V>): void

  /**
   * EXPERIMENTAL API - this api may be removed without notice.
   *
   * Makes Backstage forget about this object. This means all the prop overrides and sequenced props
   * will be reset, and the object won't show up in the exported state.
   */
  forgetObject(object: BackstageSheetObject): void

  /**
   * EXPERIMENTAL API - this api may be removed without notice.
   *
   * Makes Backstage forget about this sheet.
   */
  forgetSheet(sheet: BackstageSheet): void
}
/**
 * A type of pane an extension adds to Studio. Wrap it in {@link definePane} to
 * have `pane.state` typed from `defaultState`.
 */
export interface PaneClassDefinition<State extends {} = {}> {
  /**
   * The pane's permanent id, at least 3 characters. People's saved layouts
   * refer to it, so don't rename it: change `title` instead.
   */
  class: string
  /** Shown in the pane's title bar and as its button's tooltip. Default: `class`. */
  title?: string
  /** SVG source, for the pane's toolbar button (see {@link ToolConfigPane}). */
  icon?: string
  /**
   * Allow several of this pane at once. By default there is one, and opening
   * it again brings it to the front.
   */
  multiple?: boolean
  /**
   * The size of a new pane in pixels. With `height: 'auto'` it is as tall as its
   * content until someone resizes it. Default: 320 × 400.
   */
  defaultSize?: {width: number; height: number | 'auto'}
  /**
   * The smallest a floating pane can be. Default: 220 × 120. In docked mode's side
   * column it can be narrower, down to 220.
   */
  minSize?: {width: number; height: number}
  /**
   * Where a new pane opens: beside the outline (`'left'`, the default), beside
   * the details (`'right'`), or in the middle of the window.
   */
  defaultPosition?: 'left' | 'right' | 'center'
  /** What `pane.state` starts as. Must be JSON. */
  defaultState?: State
  /**
   * Whose CSS applies to the content. By default the node is in Studio's shadow
   * root, where your page's stylesheets can't reach. With `'page'` it's in your
   * page's own DOM, so Tailwind, CSS modules and CSS-in-JS work, and so do your
   * page's global rules.
   */
  styles?: 'studio' | 'page'
  /**
   * Render the pane into `node`, which is new and empty each time. May be async.
   *
   * A pane is mounted only while it's on screen: closing it, showing another
   * docked tab, hiding Studio, switching between docked and floating, and hot
   * reload all unmount it. Keep what must survive that in `pane.state`.
   *
   * @returns Optionally, a function that cleans up on unmount.
   */
  mount(
    context: PaneContext<State>,
  ): void | (() => void) | Promise<void | (() => void)>
}

/** What a pane's `mount` is given. */
export interface PaneContext<State extends {} = {}> {
  /** The same as `pane.id`. */
  paneId: string
  /** The element to render into. */
  node: HTMLElement
  studio: IStudio
  /** This pane: its saved state, title, and closing it. */
  pane: IPane<State>
  /**
   * Aborted when the pane unmounts. Pass it to `addEventListener` or `fetch`
   * and there's nothing to clean up.
   */
  signal: AbortSignal
}

/** An open pane. */
export interface IPane<State extends {} = {}> {
  /** Unique among open panes. */
  readonly id: string
  /** The `class` of its definition. */
  readonly class: string
  /**
   * The title in its bar. Set it to add, say, a file name. An empty string goes
   * back to the definition's title, and so does closing the pane.
   */
  title: string
  /**
   * The pane's saved state, over `defaultState`. Saved in this browser with
   * Studio's layout, never in the project. The object changes only when the
   * state does.
   */
  readonly state: Readonly<State>
  /**
   * Changes some of the state. Not an undo step. Values must be JSON;
   * `undefined` puts a key back to its default.
   */
  setState(partial: Partial<State>): void
  /** Calls `fn` when the state changes. Returns a function that stops it. */
  onStateChange(fn: (state: Readonly<State>) => void): VoidFn
  /**
   * Brings the pane to the front, or shows its tab in docked mode, and moves
   * keyboard focus to it.
   */
  focus(): void
  close(): void
}

/** Opens, closes and lists extension panes: `studio.panes`. */
export interface IStudioPanes {
  /**
   * Opens a pane, on top of the others. If it's already open, and isn't
   * `multiple`, it's focused instead.
   *
   * Studio must be initialized: call it from a toolbar button or another pane, or
   * after `await studio.initialize()`.
   *
   * @param paneClass - The `class` of a pane an extension defines.
   * @param opts - `state`: Set on the pane, over its saved state.
   * `title`: The pane's title.
   */
  open<State extends {} = {}>(
    paneClass: string,
    opts?: {state?: Partial<State>; title?: string},
  ): IPane<State>
  /** Closes a pane by its id, or every open pane of a class. */
  close(paneClassOrId: string): void
  /** Closes every open pane of the class, or opens one if there are none. */
  toggle(paneClass: string): void
  /** The open panes, of one class or all. */
  list(paneClass?: string): IPane[]
  /**
   * Calls `fn` now, and whenever a pane opens or closes.
   *
   * @returns A function that stops it.
   */
  onChange(fn: (panes: IPane[]) => void): VoidFn
}

/**
 * Returns the pane definition it's given. It's for TypeScript, which can then
 * type `pane.state` from `defaultState`.
 *
 * @example
 * ```ts
 * studio.extend({
 *   id: 'my-extension',
 *   panes: [
 *     definePane({
 *       class: 'my-pane',
 *       defaultState: {query: ''},
 *       mount({node, pane}) {
 *         node.textContent = pane.state.query // string
 *       },
 *     }),
 *   ],
 * })
 * ```
 */
export function definePane<State extends {} = {}>(
  definition: PaneClassDefinition<State>,
): PaneClassDefinition<State> {
  return definition
}

/** Toolbar icon button configuration for extension toolsets. */
export type ToolConfigIcon = {
  type: 'Icon'
  svgSource: string
  title: string
  onClick: () => void
  /**
   * When true, the button is rendered in its selected/active style.
   */
  selected?: boolean
}

/** Single option in a toolbar switch control. */
export type ToolConfigOption = {
  value: string
  label: string
  svgSource: string
}

/** Toolbar switch control that selects one of several options. */
export type ToolConfigSwitch = {
  type: 'Switch'
  value: string
  onChange: (value: string) => void
  options: ToolConfigOption[]
}

export type ToolconfigFlyoutMenuItem = {
  label: string
  onClick?: () => void
  /** Orange unsaved dot (same as outline toolbar). */
  showUnsavedIndicator?: boolean
  /**
   * When defined, the item shows a check column and is announced as a
   * checkbox (`true` = ticked). If any item in a flyout sets it, give it to
   * each item you want ticked or unticked; all items align with the column.
   */
  checked?: boolean
  /** Draw a divider above this item. */
  separatorBefore?: boolean
}

export type ToolConfigFlyoutMenu = {
  /**
   * A flyout menu
   */
  type: 'Flyout'
  /**
   * The label of the trigger button. Studio bundles its own React, so it
   * can't render elements made by your app's React.
   */
  label: string
  /**
   * Optional tooltip for the trigger button
   */
  title?: string
  /**
   * Optional test id for the trigger button
   */
  'data-testid'?: string
  items: ToolconfigFlyoutMenuItem[]
  /** Orange unsaved dot on the flyout trigger (e.g. any scene has diverged state). */
  showUnsavedIndicator?: boolean
}

/**
 * A button that opens and closes a pane. It shows the pane's own `icon` and
 * `title`, and is selected while the pane is open.
 */
export type ToolConfigPane = {
  type: 'Pane'
  /** The pane's `class`. */
  pane: string
}

/** One toolbar control in an extension toolset. */
export type ToolConfig =
  ToolConfigIcon | ToolConfigSwitch | ToolConfigFlyoutMenu | ToolConfigPane

/** Ordered list of toolbar controls shown for an extension toolset. */
export type ToolsetConfig = Array<ToolConfig>

/**
 * A Backstage.js Studio extension. You can define one either
 * in a separate package, or within your project.
 */
export interface IExtension {
  /**
   * Pick a unique ID for your extension. Ideally the name would be unique if
   * the extension was to be published to the npm repository.
   */
  id: string
  /**
   * Set this if you'd like to add a component to the global toolbar (on the top)
   *
   * @example
   * TODO
   */
  toolbars?: {
    [key in 'global' | string]: (
      set: (config: ToolsetConfig) => void,
      studio: IStudio,
    ) => () => void
  }

  /**
   * Pane types this extension adds. Open them with a `Pane` toolbar button or
   * `studio.panes.open()`.
   */
  panes?: Array<PaneClassDefinition<any>>

  /**
   * Controls for prop types made with `types.custom()`. See
   * {@link definePropEditor}.
   */
  propEditors?: Array<PropEditorDefinition<any, any>>
}

/** Screen-space rectangle of the Studio's docked inner viewport (pixels). */
export type IDockedViewport = {
  top: number
  left: number
  width: number
  height: number
}

/** Controls for showing, hiding, and docking the Studio UI. */
export interface IStudioUI {
  /**
   * Temporarily hides the studio
   */
  hide(): void
  /**
   * Whether the studio is currently visible or hidden
   */
  readonly isHidden: boolean
  /**
   * Makes the studio visible again.
   */
  restore(): void

  /**
   * Whether the studio UI is in docked layout mode, which is the default.
   */
  readonly isDocked: boolean

  /**
   * The inner viewport rectangle when docked and visible.
   * `null` when floating or when the studio is hidden.
   */
  readonly dockedViewport: IDockedViewport | null

  /**
   * Listen for docked layout mode changes. Called immediately with the
   * current value.
   */
  onDockedToggle(listener: (docked: boolean) => void): VoidFn

  /**
   * Listen for inner viewport size/position changes while docked. Called
   * immediately with the current viewport if docked. Called with `null` when
   * the viewport is released (e.g. studio hidden while docked).
   */
  onDockedResize(listener: (viewport: IDockedViewport | null) => void): VoidFn

  /**
   * Whether Studio's phone or tablet preview covers this page. The page also
   * runs in the preview then, so this copy can stop drawing. Always `false` in
   * the preview itself.
   *
   * @example
   * ```ts
   * function loop() {
   *   requestAnimationFrame(loop)
   *   if (studio.ui.isPageCovered) return
   *   renderer.render(scene, camera)
   * }
   * ```
   */
  readonly isPageCovered: boolean

  /**
   * Listen for {@link IStudioUI.isPageCovered} changing, to pause what this
   * page draws or plays. Called immediately with the current value.
   */
  onPageCoveredToggle(listener: (covered: boolean) => void): VoidFn

  /**
   * Keeps a canvas matching the docked viewport, for apps whose canvas is
   * `position: fixed`, sized with 100vw/100vh, or sized from
   * `window.innerWidth`. Works with any canvas (OGL, Pixi, raw WebGL, 2D).
   *
   * Studio marks the canvas, the overlay and their ancestors, then fires a
   * window `resize` so apps sized from `innerWidth` lay out again. Once layout
   * settles it calls `onResize` with the canvas's CSS size. It never touches
   * `canvas.width` or `canvas.height`: resize your renderer in `onResize`.
   * Does nothing until Studio docks. Several canvases can be fitted at once.
   *
   * @param canvas - The canvas to fit.
   * @param options - `overlay`: An element over the canvas that receives events;
   * fitted like the canvas.
   * `onResize`: Called with the canvas's CSS size when it is
   * docked, or has just undocked, and the size changed.
   * @returns Disposer that removes everything it added.
   *
   * @example
   * ```ts
   * const stop = studio.ui.fitDockedCanvas(canvas, {
   *   onResize({width, height}) {
   *     canvas.width = width * devicePixelRatio
   *     canvas.height = height * devicePixelRatio
   *     draw()
   *   },
   * })
   * ```
   */
  fitDockedCanvas(
    canvas: HTMLCanvasElement,
    options?: {
      overlay?: HTMLElement
      onResize?: (size: {width: number; height: number}) => void
    },
  ): VoidFn

  /**
   * Renders an extension toolset into a DOM node.
   *
   * @param toolsetId - Toolset id from the extension's `toolbars` config
   * @param htmlNode - Container element for the toolbar controls
   * @returns Disposer that unmounts the toolset
   */
  renderToolset(toolsetId: string, htmlNode: HTMLElement): () => void

  /**
   * Renders a prop's row from the details pane into a DOM node: its keyframe
   * controls, label, editor and right-click menu. Use it in a pane, or anywhere
   * on the page.
   *
   * A pointer to a compound prop renders everything in it, and `obj.props`
   * renders all the object's props.
   *
   * @experimental The rows' look, and what they fit in, may change in any release.
   *
   * @example
   * ```ts
   * const remove = studio.ui.renderProp(box.props.position, node)
   * ```
   *
   * @param pointer - A pointer to a prop of a sheet object
   * @param htmlNode - An empty element. It needs its own for each prop.
   * @returns A function that removes it
   */
  renderProp(pointer: Pointer<any>, htmlNode: HTMLElement): VoidFn
}

/** Options passed to {@link IStudio.initialize}. */
export interface _StudioInitializeOpts {
  /**
   * The local storage key to use to persist the state.
   *
   * Default: `"backstage-0.4"`
   */
  persistenceKey?: string
  /**
   * Whether to persist the changes in the browser's temporary storage.
   * It is useful to set this to false in the test environment or when debugging things.
   *
   * Default: true
   */
  usePersistentStorage?: boolean

  /** Optional custom raf driver shared with `@unseenco/backstage` for synchronized ticking. */
  rafDriver?: IRafDriver | undefined

  /**
   * Source hex for Studio’s accent palette (selection, outline, keyframes,
   * playhead, etc.). All other accent colors are derived from this value.
   * Short for `theme: {accent}`, and an accent in `theme` wins over it.
   *
   * Default: Studio's own cream accent.
   *
   * @example
   * ```ts
   * studio.initialize({accentHex: '#c026d3'})
   * ```
   */
  accentHex?: string

  /**
   * How Studio looks: colours for dark and light, corners, fonts and sizes.
   * Replaces the one in the project's config file (`settings.theme`). People
   * keep their own colour mode, UI scale and motion settings, but a theme with
   * only `dark` or only `light` colours keeps Studio in that mode.
   *
   * On a local page, Studio warns in the console about values it can't use and
   * text that's hard to read.
   *
   * Default: Studio's own look
   *
   * @example
   * ```ts
   * studio.initialize({
   *   theme: {
   *     accent: '#5b6cff',
   *     radius: 4,
   *     dark: {panel: '#10131c'},
   *     light: {panel: '#fbfaf7'},
   *   },
   * })
   * ```
   */
  theme?: StudioTheme

  /**
   * Collapse every folder in the Studio outline panel by default. Folders the
   * user (or `sheet.declareOutlineNamespace` / `setOutlineNamespaceCollapsed`)
   * has explicitly opened or closed keep that state; this only changes the
   * fallback for folders with no explicit state.
   *
   * Default: `false`
   *
   * @example
   * ```ts
   * studio.initialize({collapseOutlineFolders: true})
   * ```
   */
  collapseOutlineFolders?: boolean

  /**
   * Your own eases, by name: a cubic bezier `[x1, y1, x2, y2]`, a spring or a
   * bounce. The project's config file can hold more, under
   * `settings.easePresets`; Studio reads that file only through the dev server.
   *
   * Default: none
   *
   * @example
   * ```ts
   * studio.initialize({
   *   easePresets: {
   *     'Soft land': [0.2, 0.9, 0.3, 1.1],
   *     'Card pop': {type: 'spring', bounce: 0.4},
   *     'Ball drop': {type: 'bounce', count: 3, height: 0.25},
   *   },
   * })
   * ```
   */
  easePresets?: EasePresetsOption

  /**
   * The local Backstage dev server (`npx backstage dev`, or the Vite plugin),
   * which lets Studio write project state files: the toolbar's Publish button
   * and "Save to project" in project details.
   *
   * - omitted: look for one only when the page is served from localhost
   * - `true`: always look for one
   * - `false`: never look (Publish then downloads the state file on local pages)
   * - `{url, token}`: use this one; `url` includes the `/__backstage` path
   *
   * Default: omitted
   *
   * @example
   * ```ts
   * studio.initialize({devServer: {url: 'http://127.0.0.1:4718/__backstage'}})
   * ```
   */
  devServer?: boolean | {url?: string; token?: string}

  /**
   * Remote versions: named versions of project state, saved from a remote
   * site and merged locally. Adds Save version and Versions to the toolbar.
   * `mode` only decides which UI shows (`'dev'` adds Merge…).
   *
   * Never put an access key in a build: people pass it with
   * `?backstage=bs_site_…`, or Studio asks for it. `devKey` is for local dev only.
   *
   * Default: omitted (no remote versions UI)
   *
   * @example
   * ```ts
   * import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
   * studio.initialize({
   *   remoteVersions: {
   *     mode: import.meta.env.DEV ? 'dev' : 'remote',
   *     // Unseen's hosted server; pass `endpoint` to use your own.
   *     provider: httpVersionsProvider({
   *       site: 'acme-website',
   *       devKey: import.meta.env.VITE_BACKSTAGE_KEY,
   *     }),
   *   },
   * })
   * ```
   */
  remoteVersions?: RemoteVersionsOption

  /**
   * `'lite'` disables sequencing UI and sequence state mutations (static authoring only).
   * Implicit when importing `@unseenco/backstage/studio-lite`.
   */
  mode?: 'full' | 'lite'

  /**
   * Which parts of Studio there are.
   *
   * - `'panes'`: the toolbar, Outline, Details and the sequencer
   * - `'single-pane'`: one floating pane instead of Outline and Details, which
   *   lists the objects as folders with their props in them
   * - `'details-only'`: only that pane, for a site's visitors. It has no
   *   toolbar and always the Lite interface.
   *
   * Default: `'panes'`
   *
   * @example
   * ```ts
   * studio.initialize({layout: 'single-pane', paneAnchor: 'bottom-left'})
   * ```
   */
  layout?: StudioLayout

  /**
   * Where the pane of `'single-pane'` and `'details-only'` is until someone
   * drags it: a corner, or a distance in pixels from the sides of the window,
   * such as `{right: 40, top: 120}`.
   *
   * Default: `'top-right'`
   */
  paneAnchor?: PaneAnchor

  /**
   * Whether Studio offers its tour to someone opening it for the first time in
   * their browser. `false` only turns that off: `?backstage-tour` in the page's
   * URL and **Start tour** in Settings still start it. `'details-only'` has no
   * tour.
   *
   * Default: `true`
   *
   * @example
   * ```ts
   * studio.initialize({tour: false})
   * ```
   */
  tour?: boolean
}

/**
 * This is the public api of Backstage's studio. It is exposed through:
 *
 * @example
 * Basic usage:
 * ```ts
 * import studio from '@unseenco/backstage/studio'
 *
 * studio.initialize()
 * ```
 *
 * @example
 * Custom accent color:
 * ```ts
 * import studio from '@unseenco/backstage/studio'
 *
 * studio.initialize({accentHex: '#c026d3'})
 * ```
 *
 * @example
 * Usage with **tree-shaking**:
 * ```ts
 * import studio from '@unseenco/backstage/studio'
 *
 * if (process.env.NODE_ENV !== 'production') {
 *   studio.initialize()
 * }
 * ```
 */
export interface IStudio {
  /** UI visibility, docking, and extension toolbar rendering. */
  readonly ui: IStudioUI

  /**
   * Initializes the studio. Call it once in your index.js/index.ts module.
   * It silently ignores subsequent calls.
   */
  initialize(opts?: _StudioInitializeOpts): void

  /**
   * Runs an undo-able transaction. Creates a single undo level for all
   * the operations inside the transaction.
   *
   * Will roll back if an error is thrown.
   *
   * Pass `{undoable: false}` to persist the changes without recording an undo
   * level — useful for frequently-updated values such as a camera position that
   * should survive a page refresh but should not pollute the undo/redo stack.
   *
   * @example
   * Usage:
   * ```ts
   * studio.transaction(({set, unset}) => {
   *   set(obj.props.x, 10) // set the value of obj.props.x to 10
   *   unset(obj.props.y) // unset the override at obj.props.y
   * })
   *
   * // Non-undoable: persisted but not recorded in undo history
   * studio.transaction(({set}) => {
   *   set(obj.props.cameraPosition, newPos)
   * }, {undoable: false})
   * ```
   */
  transaction(
    fn: (api: ITransactionAPI) => void,
    opts?: {undoable?: boolean},
  ): void

  /**
   * Creates a scrub, which is just like a transaction, except you
   * can run it multiple times without creating extra undo levels.
   *
   * @example
   * Usage:
   * ```ts
   * const scrub = studio.scrub()
   * scrub.capture(({set}) => {
   *   set(obj.props.x, 10) // set the value of obj.props.x to 10
   * })
   *
   * // half a second later...
   * scrub.capture(({set}) => {
   *   set(obj.props.y, 11) // set the value of obj.props.y to 11
   *   // note that since we're not setting obj.props.x, its value reverts back to its old value (ie. not 10)
   * })
   *
   * // then either:
   * scrub.commit() // commits the scrub and creates a single undo level
   * // or:
   * scrub.reset() // clear all the ops in the scrub so we can run scrub.capture() again
   * // or:
   * scrub.discard() // clears the ops and destroys it (ie. can't call scrub.capture() anymore)
   * ```
   */
  scrub(): IScrub

  /**
   * Creates a debounced scrub, which is just like a normal scrub, but
   * automatically runs scrub.commit() after `threshhold` milliseconds have
   * passed after the last `scrub.capture`.
   *
   * @param threshhold - How long to wait before committing the scrub
   *
   * @example
   * Usage:
   * ```ts
   * // Will create a new undo-level after 2 seconds have passed
   * // since the last scrub.capture()
   * const scrub = studio.debouncedScrub(2000)
   *
   * // capture some ops
   * scrub.capture(...)
   * // wait one second
   * await delay(1000)
   * // capture more ops but no new undo level is made,
   * // because the last scrub.capture() was called less than 2 seconds ago
   * scrub.capture(...)
   *
   * // wait another seonc and half
   * await delay(1500)
   * // still no new undo level, because less than 2 seconds have passed
   * // since the last capture
   * scrub.capture(...)
   *
   * // wait 3 seconds
   * await delay(3000) // at this point, one undo level is created.
   *
   * // this call to capture will start a new undo level
   * scrub.capture(...)
   * ```
   */
  debouncedScrub(threshhold: number): Pick<IScrub, 'capture'>

  /**
   * Sets the current selection.
   *
   * @example
   * Usage:
   * ```ts
   * const sheet1: ISheet = ...
   * const obj1: ISheetObject<any> = ...
   *
   * studio.setSelection([sheet1, obj1])
   * ```
   *
   * You can read the current selection from studio.selection
   */
  setSelection(selection: Array<ISheetObject<any> | ISheet>): void

  /**
   * Calls fn every time the current selection changes.
   */
  onSelectionChange(
    fn: (s: Array<ISheetObject<{}> | ISheet>) => void,
  ): VoidFunction

  /**
   * The current selection, consisting of Sheets and Sheet Objects
   *
   * @example
   * Usage:
   * ```ts
   * console.log(studio.selection) // => [ISheetObject, ISheet]
   * ```
   */
  readonly selection: Array<ISheetObject<{}> | ISheet>

  /**
   * Registers an extension.
   *
   * @returns A function that removes the extension, its toolbar controls and its
   * panes. Panes that were open come back if the extension is registered again.
   */
  extend(
    /**
     * The extension's definition
     */
    extension: IExtension,
    opts?: {
      /**
       * Whether to reconfigure the extension. This is useful if you're
       * hot-reloading the extension.
       *
       * Open panes mount again, with their state. If the new version doesn't
       * define one, it disappears, and comes back once a later version does.
       */
      reconfigure?: boolean
    },
  ): VoidFn

  /**
   * Adds your own buttons to the Details pane, e.g. to reset an object or play
   * an animation on it. They exist only in Studio. They go at the bottom, or
   * next to a prop with `before` or `after`.
   *
   * @param target - The object to show them on, a sheet (for the sheet's own
   * Details), or a function that picks objects, including ones created later
   * @param buttons - The buttons, or a function that returns them. See
   * {@link DetailsButton}
   * @returns A function that removes them
   *
   * @example
   * Usage:
   * ```ts
   * const box = sheet.object('Box', {x: 0, y: 0})
   *
   * studio.addDetailsButtons(box, [
   *   {
   *     label: 'Reset',
   *     onClick: ({object, studio}) =>
   *       studio.transaction(({unset}) => unset(object.props)),
   *   },
   * ])
   *
   * // Under a prop instead of at the bottom
   * studio.addDetailsButtons(box, [
   *   {
   *     label: 'Centre',
   *     after: box.props.x,
   *     onClick: () => studio.transaction(({set}) => set(box.props.x, 0)),
   *   },
   * ])
   *
   * // On every object in a folder, disabled while there's nothing to do
   * studio.addDetailsButtons(
   *   (object) => object.address.objectKey.startsWith('Enemies / '),
   *   ({object}) => [
   *     {
   *       label: 'Kill',
   *       disabled: object.value.health === 0,
   *       onClick: () =>
   *         studio.transaction(({set}) => set(object.props.health, 0)),
   *     },
   *   ],
   * )
   * ```
   */
  addDetailsButtons<Props extends UnknownShorthandCompoundProps>(
    target: ISheetObject<Props>,
    buttons: DetailsButtons<DetailsButtonContext<Props>>,
  ): VoidFunction
  addDetailsButtons(
    target: ISheet,
    buttons: DetailsButtons<SheetDetailsButtonContext>,
  ): VoidFunction
  addDetailsButtons(
    target: (object: ISheetObject<any>) => boolean,
    buttons: DetailsButtons<DetailsButtonContext>,
  ): VoidFunction

  /**
   * Opens, closes and lists the panes extensions define.
   */
  readonly panes: IStudioPanes

  /**
   * Returns the Backstage.js project that contains the studio's sheets and objects.
   *
   * It is useful if you'd like to have sheets/objects that are present only when
   * studio is present.
   */
  getStudioProject(): IProject

  /**
   * Creates a JSON object that contains the state of the project. You can use this
   * to programmatically save the state of your projects to the storage system of your
   * choice, rather than manually clicking on the "Export" button in the UI.
   *
   * @param projectId - same projectId as in `core.getProject(projectId)`
   *
   * @example
   * Usage:
   * ```ts
   * const projectId = "project"
   * const json = studio.createContentOfSaveFile(projectId)
   * const string = JSON.stringify(json)
   * fetch(`/projects/${projectId}/state`, {method: 'POST', body: string}).then(() => {
   *   console.log("Saved")
   * })
   * ```
   */
  createContentOfSaveFile(projectId: string): Record<string, unknown>

  /**
   * Clears the persisted studio state (panel layout, sequencer scroll/zoom,
   * pin states, etc.) and resets the in-memory studio preferences to their
   * defaults. Project animation data is not affected.
   *
   * @param persistenceKey - same persistenceKey as in `studio.initialize(opts)`, if any
   */
  clearStudioState(persistenceKey?: string): void

  /**
   * Clears the persisted project state (keyframes, sheets, static overrides,
   * etc.) and resets the in-memory project data. Each loaded project is
   * re-initialized from its on-disk state (if any). Studio preferences are
   * not affected.
   *
   * @param persistenceKey - same persistenceKey as in `studio.initialize(opts)`, if any
   */
  clearProjectState(persistenceKey?: string): Promise<void>

  /**
   * Turns off all of Studio's keyboard shortcuts, including the sequencer's and
   * those of extensions that follow `keyboardShortcutsEnabled`, so your page
   * gets the keys. `Escape` still cancels and closes things in Studio.
   * Also see `enableKeyboardShortcuts()`.
   */
  disableKeyboardShortcuts(): void

  /**
   * Turns Studio's keyboard shortcuts back on. Play/pause stays off if
   * `disablePlayPauseKeyboardShortcut()` turned it off.
   */
  enableKeyboardShortcuts(): void

  /**
   * False after `disableKeyboardShortcuts()`. For extensions with keys of their
   * own to check.
   */
  readonly keyboardShortcutsEnabled: boolean

  /**
   * Disables the play/pause keyboard shortcut (spacebar).
   * Also see `enablePlayPauseKeyboardShortcut()` to re-enable it.
   */
  disablePlayPauseKeyboardShortcut(): void

  /**
   * Re-enables the play/pause keyboard shortcut (spacebar).
   */
  enablePlayPauseKeyboardShortcut(): void

  /**
   * Clears persistent storage and ensures that the current state will not be
   * saved on window unload. Further changes to state will continue writing to
   * persistent storage, if enabled during initialization.
   *
   * @param persistenceKey - same persistencyKey as in `studio.initialize(opts)`, if any
   */
  clearPersistentStorage(persistenceKey?: string): void

  /**
   * This is functionally the same as `studio.createContentOfSaveFile()`, but
   * returns a typed object instead of a JSON object.
   *
   * See {@link __UNSTABLE_Project_OnDiskState} for more information.
   */
  createContentOfSaveFileTyped(
    projectId: string,
  ): __UNSTABLE_Project_OnDiskState
}

export default class BackstageStudio implements IStudio {
  readonly ui = {
    hide() {
      getStudio().ui.hide()
    },

    get isHidden(): boolean {
      return getStudio().ui.isHidden
    },

    restore() {
      getStudio().ui.restore()
    },

    get isDocked(): boolean {
      return getStudio().ui.isDocked
    },

    get dockedViewport() {
      return getStudio().ui.dockedViewport
    },

    onDockedToggle(listener: (docked: boolean) => void) {
      return getStudio().ui.onDockedToggle(listener)
    },

    onDockedResize(listener: (viewport: IDockedViewport | null) => void) {
      return getStudio().ui.onDockedResize(listener)
    },

    get isPageCovered(): boolean {
      return getStudio().ui.isPageCovered
    },

    onPageCoveredToggle(listener: (covered: boolean) => void) {
      return getStudio().ui.onPageCoveredToggle(listener)
    },

    fitDockedCanvas(
      canvas: HTMLCanvasElement,
      options?: {
        overlay?: HTMLElement
        onResize?: (size: {width: number; height: number}) => void
      },
    ) {
      return getStudio().ui.fitDockedCanvas(canvas, options)
    },

    renderToolset(toolsetId: string, htmlNode: HTMLElement) {
      return getStudio().ui.renderToolset(toolsetId, htmlNode)
    },

    renderProp(pointer: Pointer<any>, htmlNode: HTMLElement) {
      return getStudio().ui.renderProp(pointer, htmlNode)
    },
  }

  private readonly _cache = new SimpleCache()

  /**
   * @internal
   */
  constructor(internals: Studio) {}

  initialize(opts?: Parameters<IStudio['initialize']>[0]): Promise<void> {
    const studio = getStudio()
    return studio.initialize(opts)
  }

  extend(extension: IExtension, opts?: {reconfigure?: boolean}): VoidFn {
    return getStudio().extend(extension, opts)
  }

  get panes(): IStudioPanes {
    return getStudio().paneManager.publicApi
  }

  transaction(
    fn: (api: ITransactionAPI) => void,
    opts?: {undoable?: boolean},
  ): void {
    let ops: ReturnType<typeof recordEdits>['ops'] | undefined
    getStudio().transaction(({set, unset, stateEditors}) => {
      const forgetObject = (object: BackstageSheetObject) => {
        if (!isSheetObjectPublicAPI(object)) {
          throw new Error(
            `object in transactionApi.forgetObject(object) must be the return type of sheet.object(...)`,
          )
        }

        stateEditors.coreByProject.historic.sheetsById.forgetObject(
          object.address,
        )
      }

      const forgetSheet = (sheet: BackstageSheet) => {
        if (!isSheetPublicAPI(sheet)) {
          throw new Error(
            `sheet in transactionApi.forgetSheet(sheet) must be the return type of project.sheet()`,
          )
        }

        stateEditors.coreByProject.historic.sheetsById.forgetSheet(
          sheet.address,
        )
      }

      const recorder = isPreviewWindow() && recordEdits({set, unset})
      fn({
        ...(recorder ? recorder.api : {set, unset}),
        forgetObject,
        forgetSheet,
      })
      if (recorder) ops = recorder.ops
    }, opts)
    if (ops) sendEdits(ops, opts)
  }

  private _getSelectionPrism(): Prism<(ISheetObject | ISheet)[]> {
    return this._cache.get('_getSelectionPrism()', () =>
      prism((): (ISheetObject | ISheet)[] => {
        return getOutlineSelection()
          .filter(
            (s): s is SheetObject | Sheet =>
              s.type === 'Backstage_SheetObject' ||
              s.type === 'Backstage_Sheet',
          )
          .map((s) => s.publicApi)
      }),
    )
  }

  private _getSelection(): (ISheetObject | ISheet)[] {
    return this._getSelectionPrism().getValue()
  }

  setSelection(selection: Array<ISheetObject | ISheet>): void {
    const sanitizedSelection = [...selection]
      .filter((s) => isSheetObjectPublicAPI(s) || isSheetPublicAPI(s))
      .map((s) => getStudio().corePrivateAPI!(s))
    const previous = isPreviewWindow() ? this._getSelection() : []

    getStudio().transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.outline.selection.set(
        sanitizedSelection,
      )
    })
    if (isPreviewWindow()) {
      sendSelection(
        sanitizedSelection,
        previous.map((s) => getStudio().corePrivateAPI!(s)),
      )
    }
  }

  onSelectionChange(fn: (s: (ISheetObject | ISheet)[]) => void): VoidFn {
    const studio = getStudio()

    return this._getSelectionPrism().onChange(studio.ticker, fn, true)
  }

  get selection(): Array<ISheetObject | ISheet> {
    return this._getSelection()
  }

  scrub(): IScrub {
    return sendScrub(getStudio().scrub())
  }

  getStudioProject() {
    const core = getStudio().core
    if (!core) {
      throw new Error(`You're calling studio.getStudioProject() before \`@unseenco/backstage\` is loaded. To fix this:
1. Check if \`@unseenco/backstage\` is import/required in your bundle.
2. Check the stack trace of this error and make sure the funciton that calls getStudioProject() is run after \`@unseenco/backstage\` is loaded.`)
    }
    return getStudio().getStudioProject(core)
  }

  debouncedScrub(threshold: number = 1000): Pick<IScrub, 'capture'> {
    let currentScrub: IScrub | undefined
    const scheduleCommit = debounce(() => {
      const s = currentScrub
      if (!s) return
      currentScrub = undefined
      s.commit()
    }, threshold)

    const capture = (arg: $IntentionalAny) => {
      if (!currentScrub) {
        currentScrub = this.scrub()
      }
      let errored = true
      try {
        currentScrub.capture(arg)
        errored = false
      } finally {
        if (errored) {
          const s = currentScrub
          currentScrub = undefined
          s.discard()
        } else {
          scheduleCommit()
        }
      }
    }

    return {capture}
  }

  addDetailsButtons(
    target: Parameters<typeof addDetailsButtons>[0],
    buttons: DetailsButtons<any>,
  ): VoidFn {
    return addDetailsButtons(target, buttons)
  }

  createContentOfSaveFile(projectId: string): Record<string, unknown> {
    return getStudio().createContentOfSaveFile(
      projectId as ProjectId,
    ) as $IntentionalAny
  }

  disableKeyboardShortcuts(): void {
    setKeyboardShortcutsEnabled(false)
  }

  enableKeyboardShortcuts(): void {
    setKeyboardShortcutsEnabled(true)
  }

  get keyboardShortcutsEnabled(): boolean {
    return areKeyboardShortcutsEnabled()
  }

  disablePlayPauseKeyboardShortcut(): void {
    disablePlayPauseKeyboardShortcut()
  }

  enablePlayPauseKeyboardShortcut(): void {
    enablePlayPauseKeyboardShortcut()
  }

  clearPersistentStorage(persistenceKey?: string): void {
    return getStudio().clearPersistentStorage(persistenceKey)
  }

  createContentOfSaveFileTyped(
    projectId: string,
  ): __UNSTABLE_Project_OnDiskState {
    return getStudio().createContentOfSaveFile(projectId) as $IntentionalAny
  }

  clearStudioState(persistenceKey?: string): void {
    getStudio().clearStudioPersistentStorage(persistenceKey)
  }

  clearProjectState(persistenceKey?: string): Promise<void> {
    return getStudio().clearProjectPersistentStorage(persistenceKey)
  }
}
