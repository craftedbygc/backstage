/*
 * @jest-environment jsdom
 */
import type {Store} from 'redux'
import type {FullStudioState} from '@unseenco/backstage/studio/store/index'
import {studioActions} from '@unseenco/backstage/studio/store'
import {
  BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX,
  persistStateOfStudio,
  THEATRE_LEGACY_PERSISTENCE_PREFIX,
} from './persistStateOfStudio'
import {
  getLegacyStorageKey,
  getProjectStorageKey,
  getStudioStorageKey,
} from './splitPersistentState'

type TestStore = Store<FullStudioState> & {
  dispatched: unknown[]
  notifySubscribers: () => void
}

function createTestStore(): TestStore {
  const dispatched: unknown[] = []
  const listeners: Array<() => void> = []
  const state = {
    $persistent: {
      historic: {innerState: {coreByProject: {}}},
      ahistoric: {coreByProject: {}},
    },
    historic: {
      coreByProject: {},
      projects: {stateByProjectId: {}},
      autoKey: true,
      panelInstanceDesceriptors: {},
    },
    ahistoric: {
      visibilityState: 'everythingIsVisible',
      theTrigger: {
        position: {
          closestCorner: 'bottomLeft',
          distanceFromHorizontalEdge: 0.02,
          distanceFromVerticalEdge: 0.02,
        },
      },
      coreByProject: {},
      projects: {stateByProjectId: {}},
    },
    ephemeral: {
      initialised: false,
      coreByProject: {},
      projects: {stateByProjectId: {}},
      extensions: {byId: {}},
    },
    undo: {history: {commitsByHash: {}, listOfCommitHashes: []}},
    $temps: {permanent: {}, tempActions: []},
  } as unknown as FullStudioState

  return {
    dispatched,
    getState: () => state as FullStudioState,
    dispatch: (action: unknown) => {
      dispatched.push(action)
      return action
    },
    subscribe: (listener: () => void) => {
      listeners.push(listener)
      return () => {}
    },
    notifySubscribers: () => listeners.forEach((l) => l()),
    replaceReducer: () => {},
  } as unknown as TestStore
}

describe('persistStateOfStudio canSave', () => {
  const studioKey = getStudioStorageKey(BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)
  const projectKey = getProjectStorageKey(BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)

  beforeEach(() => {
    localStorage.clear()
    jest.useFakeTimers()
  })
  afterEach(() => jest.useRealTimers())

  test('writes nothing while another window owns the saved state', () => {
    let canSave = false
    const store = createTestStore()
    persistStateOfStudio(
      store,
      () => {},
      BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX,
      () => canSave,
    )

    store.notifySubscribers()
    jest.advanceTimersByTime(2000)
    window.dispatchEvent(new Event('beforeunload'))
    expect(localStorage).toHaveLength(0)

    canSave = true
    store.notifySubscribers()
    jest.advanceTimersByTime(2000)
    expect(localStorage.getItem(studioKey)).not.toBeNull()
    expect(localStorage.getItem(projectKey)).not.toBeNull()
  })

  test('still loads the saved state', () => {
    localStorage.setItem(
      studioKey,
      JSON.stringify({ahistoric: {visibilityState: 'everythingIsHidden'}}),
    )
    localStorage.setItem(
      projectKey,
      JSON.stringify({historic: {}, ahistoric: {coreByProject: {}}}),
    )
    const store = createTestStore()
    persistStateOfStudio(
      store,
      () => {},
      BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX,
      () => false,
    )
    expect(
      store.dispatched.some((action) =>
        studioActions.replacePersistentState.is(action),
      ),
    ).toBe(true)
  })
})

describe('persistStateOfStudio theatre → backstage migration', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  test('loads split theatre-0.4 keys when backstage keys are empty', () => {
    const theatreStudio = {panelWidths: {left: 200}}
    const theatreProject = {projects: {stateByProjectId: {}}}
    localStorage.setItem(
      getStudioStorageKey(THEATRE_LEGACY_PERSISTENCE_PREFIX),
      JSON.stringify(theatreStudio),
    )
    localStorage.setItem(
      getProjectStorageKey(THEATRE_LEGACY_PERSISTENCE_PREFIX),
      JSON.stringify(theatreProject),
    )

    const store = createTestStore()
    persistStateOfStudio(store, () => {}, BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)

    expect(
      store.dispatched.some((action) =>
        studioActions.replacePersistentState.is(action),
      ),
    ).toBe(true)
  })

  test('skips theatre migration when backstage split keys already exist', () => {
    localStorage.setItem(
      getStudioStorageKey(BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX),
      JSON.stringify({ahistoric: {visibilityState: 'everythingIsHidden'}}),
    )
    localStorage.setItem(
      getStudioStorageKey(THEATRE_LEGACY_PERSISTENCE_PREFIX),
      JSON.stringify({panelWidths: {left: 1}}),
    )

    const store = createTestStore()
    persistStateOfStudio(store, () => {}, BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)

    expect(store.dispatched).toEqual([
      studioActions.replacePersistentState(
        expect.objectContaining({
          ahistoric: {visibilityState: 'everythingIsHidden', coreByProject: {}},
        }),
      ),
    ])
  })

  test('does not read theatre keys for a custom persistence prefix', () => {
    const custom = 'my-custom-key'
    localStorage.setItem(
      getStudioStorageKey(THEATRE_LEGACY_PERSISTENCE_PREFIX),
      JSON.stringify({panelWidths: {left: 1}}),
    )

    const store = createTestStore()
    persistStateOfStudio(store, () => {}, custom)

    expect(localStorage.getItem(getStudioStorageKey(custom))).toBeNull()
    expect(store.dispatched).toEqual([])
  })

  test('loads combined theatre legacy .persistent key', () => {
    const legacy = {
      studio: {panelWidths: {left: 10}},
      project: {projects: {stateByProjectId: {}}},
    }
    localStorage.setItem(
      getLegacyStorageKey(THEATRE_LEGACY_PERSISTENCE_PREFIX),
      JSON.stringify(legacy),
    )

    const store = createTestStore()
    persistStateOfStudio(store, () => {}, BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)

    expect(
      store.dispatched.some((action) =>
        studioActions.replacePersistentState.is(action),
      ),
    ).toBe(true)
  })

  test('SecurityError on read still calls onInitialize', () => {
    const getItem = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    const onInitialize = jest.fn()
    const store = createTestStore()
    persistStateOfStudio(
      store,
      onInitialize,
      BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX,
    )
    expect(onInitialize).toHaveBeenCalled()
    getItem.mockRestore()
  })

  test('quota error on write does not throw on repeated persist attempts', () => {
    jest.useFakeTimers()
    const setItem = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('quota', 'QuotaExceededError')
      })

    const store = createTestStore()
    persistStateOfStudio(store, () => {}, BACKSTAGE_DEFAULT_PERSISTENCE_PREFIX)
    store.notifySubscribers()
    expect(() => jest.advanceTimersByTime(2000)).not.toThrow()
    store.notifySubscribers()
    expect(() => jest.advanceTimersByTime(2000)).not.toThrow()
    expect(setItem).toHaveBeenCalled()

    setItem.mockRestore()
    jest.useRealTimers()
  })
})
