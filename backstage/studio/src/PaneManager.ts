import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import type {
  PaneInstanceId,
  UIPanelId,
} from '@unseenco/backstage-shared/utils/ids'
import isEqual from 'fast-deep-equal'
import SimpleCache from '@unseenco/backstage-shared/utils/SimpleCache'
import type {
  $IntentionalAny,
  SerializableMap,
  StrictRecord,
} from '@unseenco/backstage-shared/utils/types'
import {
  freePaneCascade,
  paneDefaultPosition,
} from './panels/BasePanel/extensionPanePosition'
import {
  focusPaneContent,
  focusPaneOnMount,
} from './panels/BasePanel/mountedPanes'
import {bringPaneToFront} from './panels/BasePanel/paneStackAtom'
import {
  mergedIdOf,
  showTab,
  splitOff,
} from './panels/BasePanel/mergedPanesState'
import type {Studio} from './Studio'
import type {IPane, IStudioPanes, PaneClassDefinition} from './BackstageStudio'

/** An open pane whose extension is registered. */
export type PaneInstance = {
  instanceId: PaneInstanceId
  definition: PaneClassDefinition<$IntentionalAny>
  /** Steps away from its default position (see `extensionPanePosition.ts`). */
  cascade: number
  /** What the extension gets. */
  pane: IPane
}

/** Above this, one pane's state takes a real share of localStorage's ~5 MB. */
const largeStateLength = 100 * 1000

export const panelIdOfPane = (id: string) => `pane-${id}` as UIPanelId

export default class PaneManager {
  private readonly _cache = new SimpleCache()
  private readonly _handles = new Map<PaneInstanceId, IPane>()
  private readonly _warnedAboutSize = new Set<PaneInstanceId>()

  /** `studio.panes` */
  readonly publicApi: IStudioPanes = {
    open: (paneClass, opts) => this._open(paneClass, opts) as $IntentionalAny,
    close: (paneClassOrId) => this._close(paneClassOrId),
    toggle: (paneClass) => {
      if (this._list(paneClass).length > 0) this._close(paneClass)
      else this._open(paneClass)
    },
    list: (paneClass) => [...this._list(paneClass)],
    onChange: (fn) =>
      this._openPanesD.onChange(
        this._studio.ticker,
        (panes) => fn([...panes]),
        true,
      ),
  }

  constructor(private readonly _studio: Studio) {}

  /** The open panes, by id. Doesn't change with their state or title. */
  get allPanesD(): Prism<StrictRecord<PaneInstanceId, PaneInstance>> {
    return this._cache.get('allPanesD', () =>
      prism((): StrictRecord<PaneInstanceId, PaneInstance> => {
        const {atomP} = this._studio
        const openPanes = val(atomP.ahistoric.panes) ?? {}
        const paneClasses = val(atomP.ephemeral.extensions.paneClasses)

        const instances: StrictRecord<PaneInstanceId, PaneInstance> = {}
        for (const [id, openPane] of Object.entries(openPanes)) {
          const definition =
            openPane && paneClasses[openPane.paneClass]?.classDefinition
          // Its extension isn't registered (yet).
          if (!definition) continue
          const instanceId = id as PaneInstanceId
          const {paneClass, cascade = 0} = openPane
          instances[instanceId] = prism.memo(
            `instance-${id}`,
            () => ({
              instanceId,
              definition,
              cascade,
              pane: this._handleOf(instanceId, paneClass),
            }),
            [definition, cascade],
          )
        }
        return instances
      }),
    )
  }

  /** The panes that are in the side column in docked mode, in tab order. */
  get dockedPanesD(): Prism<PaneInstance[]> {
    return this._cache.get('dockedPanesD', () =>
      prism(() => {
        const floating = val(this._studio.atomP.ahistoric.floatingPanes) ?? {}
        return Object.values(val(this.allPanesD))
          .map((pane) => pane!)
          .filter((pane) => !floating[pane.instanceId])
      }),
    )
  }

  /** The one of them that shows. */
  get activeDockedPaneD(): Prism<PaneInstance | undefined> {
    return this._cache.get('activeDockedPaneD', () =>
      prism(() => {
        const docked = val(this.dockedPanesD)
        const id = val(this._studio.atomP.ahistoric.activeDockedPane)
        return (
          docked.find((pane) => pane.instanceId === id) ??
          docked[docked.length - 1]
        )
      }),
    )
  }

  /** The docked pane to show once `leaving` aren't docked any more. */
  private _nextActiveDockedPane(leaving: PaneInstanceId[]) {
    const active = this.activeDockedPaneD.getValue()?.instanceId
    const ids = this.dockedPanesD.getValue().map((pane) => pane.instanceId)
    const index = active ? ids.indexOf(active) : -1
    const stays = (id: PaneInstanceId) => !leaving.includes(id)
    return (
      ids.slice(Math.max(index, 0)).find(stays) ??
      ids.slice(0, Math.max(index, 0)).reverse().find(stays)
    )
  }

  /**
   * In docked mode, moves a pane into the side column, or out of it to float over
   * the page. Focus goes with it.
   */
  setDocked(id: PaneInstanceId, docked: boolean) {
    const nextActive = docked ? id : this._nextActiveDockedPane([id])
    this._studio.transaction(({drafts}) => {
      const {ahistoric} = drafts
      ahistoric.floatingPanes ??= {}
      if (docked) {
        delete ahistoric.floatingPanes[id]
        // The last tab.
        const openPane = ahistoric.panes![id]!
        delete ahistoric.panes![id]
        ahistoric.panes![id] = openPane
      } else {
        ahistoric.floatingPanes[id] = true
      }
      ahistoric.activeDockedPane = nextActive
    })
    bringPaneToFront(panelIdOfPane(id))
    focusPaneOnMount(id)
  }

  /**
   * On top of the other floating panes, and the open tab of the column or of
   * the pane it was merged into.
   */
  bringToFront(id: PaneInstanceId) {
    const panelId = panelIdOfPane(id)
    bringPaneToFront(panelId)
    const {floatingPanes, activeDockedPane, mergedPanes} = val(
      this._studio.atomP.ahistoric,
    )
    const mergedId = mergedIdOf(mergedPanes, panelId)
    if (mergedId) bringPaneToFront(mergedId)
    const isShown = !mergedId || mergedPanes![mergedId]!.active === panelId
    const isInFront = floatingPanes?.[id] || activeDockedPane === id
    if (isShown && isInFront) return
    this._studio.transaction(({drafts}) => {
      if (!isShown) showTab(drafts.ahistoric, panelId)
      if (!isInFront) drafts.ahistoric.activeDockedPane = id
    })
  }

  /** Changes only when a pane opens or closes. */
  private get _openPanesD(): Prism<IPane[]> {
    return this._cache.get('openPanesD', () =>
      prism(() => {
        const panes = Object.values(val(this.allPanesD)).map((p) => p!.pane)
        return prism.memo('panes', () => panes, [
          // Sorted, since docking a pane moves it.
          panes
            .map((pane) => pane.id)
            .sort()
            .join('\n'),
        ])
      }),
    )
  }

  private _list(paneClass?: string): IPane[] {
    const panes = this._openPanesD.getValue()
    return paneClass === undefined
      ? panes
      : panes.filter((pane) => pane.class === paneClass)
  }

  private _definitionOf(paneClass: string) {
    return this._studio.atomP.ephemeral.extensions.paneClasses[paneClass]
      .classDefinition
  }

  private _open(
    paneClass: string,
    opts: {state?: object; title?: string} = {},
  ): IPane {
    const {atomP} = this._studio
    if (!val(atomP.ephemeral.initialised)) {
      throw new Error(
        `Can't open pane "${paneClass}" before Studio is initialized. Call studio.panes.open() after \`await studio.initialize()\`.`,
      )
    }
    const definition = val(this._definitionOf(paneClass))
    if (!definition) {
      throw new Error(
        `Pane class "${paneClass}" is not registered. Define it in an extension's \`panes\` and call studio.extend() first.`,
      )
    }

    const alreadyOpen = definition.multiple
      ? undefined
      : this._list(paneClass)[0]
    if (alreadyOpen) {
      if (opts.state) alreadyOpen.setState(opts.state)
      if (opts.title !== undefined) alreadyOpen.title = opts.title
      alreadyOpen.focus()
      return alreadyOpen
    }

    const openPanes = val(atomP.ahistoric.panes) ?? {}
    const positions = val(atomP.historic.panelPositions) ?? {}
    let id = `${paneClass} #1` as PaneInstanceId
    // A closed `multiple` pane leaves its position behind: removing it would be
    // an undo step. A new pane mustn't take it over.
    for (
      let i = 2;
      definition.multiple && (openPanes[id] || positions[panelIdOfPane(id)]);
      i++
    ) {
      id = `${paneClass} #${i}` as PaneInstanceId
    }

    const siblings = Object.values(openPanes).filter(
      (pane) => pane!.paneClass === paneClass,
    )
    let number = 1
    while (siblings.some((pane) => pane!.number === number)) number++

    const cascade = positions[panelIdOfPane(id)]
      ? 0
      : freePaneCascade(
          definition,
          Object.values(this.allPanesD.getValue()).map(
            (other) =>
              positions[panelIdOfPane(other!.instanceId)] ??
              paneDefaultPosition(other!.definition, other!.cascade),
          ),
        )

    this._studio.transaction(({drafts}) => {
      drafts.ahistoric.panes ??= {}
      drafts.ahistoric.panes[id] = {
        paneClass,
        number,
        ...(opts.title ? {title: opts.title} : {}),
        ...(cascade > 0 ? {cascade} : {}),
      }
    })
    const pane = this._handleOf(id, paneClass)
    if (opts.state) pane.setState(opts.state)

    this.bringToFront(id)
    return pane
  }

  private _close(paneClassOrId: string) {
    const openPanes = val(this._studio.atomP.ahistoric.panes) ?? {}
    const ids = (Object.keys(openPanes) as PaneInstanceId[]).filter(
      (id) =>
        id === paneClassOrId || openPanes[id]!.paneClass === paneClassOrId,
    )
    if (ids.length === 0) return
    const nextActive = this._nextActiveDockedPane(ids)
    this._studio.transaction(({drafts}) => {
      const {panes, paneStates, floatingPanes} = drafts.ahistoric
      drafts.ahistoric.activeDockedPane = nextActive
      for (const id of ids) {
        const {paneClass} = openPanes[id]!
        delete panes![id]
        if (val(this._definitionOf(paneClass))?.multiple) {
          delete paneStates?.[id]
          delete floatingPanes?.[id]
          splitOff(drafts.ahistoric, panelIdOfPane(id))
        }
      }
    })
    for (const id of ids) this._warnedAboutSize.delete(id)
  }

  /** One object per pane, so extensions can compare them. */
  private _handleOf(id: PaneInstanceId, paneClass: string): IPane {
    const existing = this._handles.get(id)
    if (existing) return existing

    const {atomP} = this._studio
    const titleD = this.titleD(id, paneClass)
    // One object until the state changes, however it's read.
    let last: {defaults?: {}; saved?: {}; state: Readonly<{}>} | undefined
    const readState = () => {
      const defaults = val(this._definitionOf(paneClass))?.defaultState
      const saved = val(atomP.ahistoric.paneStates[id])
      if (!last || last.defaults !== defaults || last.saved !== saved) {
        const state = Object.freeze({...defaults, ...saved})
        last = {defaults, saved, state}
      }
      return last.state
    }
    const stateD = prism(readState)

    const manager = this
    const pane: IPane<$IntentionalAny> = {
      id,
      class: paneClass,
      get title() {
        return titleD.getValue()
      },
      set title(title: string) {
        manager._setTitle(id, title)
      },
      get state() {
        return readState()
      },
      setState: (partial) => this._setState(id, partial),
      onStateChange: (fn) => stateD.onChange(this._studio.ticker, fn),
      focus: () => {
        if (!val(atomP.ahistoric.panes[id])) return
        this.bringToFront(id)
        focusPaneContent(id)
      },
      close: () => this._close(id),
    }
    this._handles.set(id, pane)
    return pane
  }

  /** The title in a pane's bar. */
  titleD(id: PaneInstanceId, paneClass: string): Prism<string> {
    return this._cache.get(`title-${id}`, () =>
      prism(() => {
        const openPane = val(this._studio.atomP.ahistoric.panes[id])
        if (openPane?.title) return openPane.title
        const title = val(this._definitionOf(paneClass))?.title ?? paneClass
        const number = openPane?.number ?? 1
        return number > 1 ? `${title} ${number}` : title
      }),
    )
  }

  private _setTitle(id: PaneInstanceId, title: string) {
    const openPane = val(this._studio.atomP.ahistoric.panes[id])
    if (!openPane || (openPane.title ?? '') === title) return
    this._studio.transaction(({drafts}) => {
      const draft = drafts.ahistoric.panes![id]!
      if (title) draft.title = title
      else delete draft.title
    })
  }

  private _setState(id: PaneInstanceId, partial: object) {
    const {atomP} = this._studio
    const openPane = val(atomP.ahistoric.panes[id])
    // Closed, so there may be nothing left to save it for.
    if (!openPane) return

    const saved = val(atomP.ahistoric.paneStates[id])
    // A copy: the store freezes what it's given, and drops what isn't JSON
    // when it saves.
    const next: SerializableMap = JSON.parse(
      JSON.stringify({...saved, ...partial}),
    )
    const defaults = val(this._definitionOf(openPane.paneClass))?.defaultState
    // Compared with the defaults in place, so setting one doesn't save it.
    if (isEqual({...defaults, ...saved}, {...defaults, ...next})) return

    const json = JSON.stringify(next)
    if (json.length > largeStateLength && !this._warnedAboutSize.has(id)) {
      this._warnedAboutSize.add(id)
      console.warn(
        `The state of pane "${id}" is ${Math.round(json.length / 1000)} KB. It's saved in localStorage with your projects' unsaved changes, which stop saving when that is full. Keep large data elsewhere.`,
      )
    }

    this._studio.transaction(({drafts}) => {
      drafts.ahistoric.paneStates ??= {}
      drafts.ahistoric.paneStates[id] = next
    })
  }
}
