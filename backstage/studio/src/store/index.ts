import type {StudioState} from '@unseenco/backstage/studio/store/types'
import actionCreator from '@unseenco/backstage/studio/utils/redux/actionCreator'
import type {IWithHistory} from '@unseenco/backstage/studio/utils/redux/withHistory/withHistory'
import {
  dropEmptyCommits,
  historicActions,
  pushEmptyCommit,
  withHistory,
} from '@unseenco/backstage/studio/utils/redux/withHistory/withHistory'
import type {ReduxReducer} from '@unseenco/backstage-shared/utils/types'
import logger from '@unseenco/backstage-shared/logger'
import {applyChanges} from './applyChanges'
import type {ApplyChangesEnv} from './applyChanges'
import {
  carryAgentEdits,
  markAgentEdits,
  pruneAgentEdits,
  sameApartFromAgentEdits,
} from './agentEdits'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'

const initialState: StudioState = {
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
    projects: {
      stateByProjectId: {},
    },
  },
  historic: {
    projects: {
      stateByProjectId: {},
    },
    autoKey: true,
    coreByProject: {},
    panelInstanceDesceriptors: {},
  },
  ephemeral: {
    initialised: false,
    coreByProject: {},
    projects: {
      stateByProjectId: {},
    },
    extensions: {
      byId: {},
      paneClasses: {},
    },
    showOutline: false,
  },
}

export type StudioPersistentState = {
  historic: IWithHistory<StudioState['historic']>
  ahistoric: StudioState['ahistoric']
}

export type FullStudioState = {
  $temps: {
    permanent: PermanentState
    tempActions: Array<(typeof _pushTemporaryAction)['ActionType']>
    previewLayer?: PreviewLayer
  }
} & StudioState & {$persistent: StudioPersistentState}

type PermanentState = {
  $persistent: StudioPersistentState
  ephemeral: StudioState['ephemeral']
}

/**
 * Pending edits (an agent's) shown over the permanent state. Unlike a temp
 * action, which replays on top of whatever is committed meanwhile, the layer
 * lets the person keep editing what they see: their edits are committed to the
 * permanent state, where discarding the layer leaves them, and stay on top in
 * the layer.
 */
export type PreviewLayer = {
  /**
   * What is shown at each undo step made or visited while the layer is up, and
   * the permanent state it belongs to. Keyed by commit hash.
   */
  steps: Record<string, {base: Historic; view: Historic}>
  env: ApplyChangesEnv
}

type Historic = StudioState['historic']

const replacePersistentState = actionCreator(
  '@storeBundle/replacePersistentState',
  (s: StudioPersistentState) => s,
)

const reduceParts = actionCreator(
  '@storeBundle/reduceParts',
  (fn: (wholeState: StudioState) => StudioState) => fn,
)

export const studioActions = {
  historic: historicActions,
  replacePersistentState,
  reduceParts,
}

const setInnerHistoricState = actionCreator(
  '@storeBundle/setInnerHistoricState',
  (s: StudioState['historic']) => s,
)

const historicInnerReducer = (
  s: StudioState['historic'] | undefined = initialState.historic,
  action: unknown,
): StudioState['historic'] => {
  if (setInnerHistoricState.is(action)) {
    return action.payload
  } else {
    return s
  }
}

const historicWrappedReducer = withHistory(historicInnerReducer)

const permanentReducer = (
  prevState: PermanentState | undefined,
  action: unknown,
  opts: {withoutUndoStep?: boolean} = {},
): PermanentState => {
  if (replacePersistentState.is(action)) {
    const {historic, ahistoric} = action.payload
    const ephemeral = prevState?.ephemeral || initialState.ephemeral

    return {
      $persistent: {historic, ahistoric},
      ephemeral,
    }
  } else if (!prevState) {
    const historic = historicWrappedReducer(undefined, {})
    const ahistoric = initialState.ahistoric
    const ephemeral = initialState.ephemeral

    return {
      $persistent: {historic, ahistoric},
      ephemeral,
    }
  } else {
    let {historic, ahistoric} = prevState.$persistent
    let {ephemeral} = prevState

    if (reduceParts.is(action)) {
      const wholeState: StudioState = {
        historic: prevState.$persistent.historic.innerState,
        ahistoric: prevState.$persistent.ahistoric,
        ephemeral: prevState.ephemeral,
      }
      const reduced = action.payload(wholeState)
      if (reduced === wholeState) return prevState

      if (historic.innerState !== reduced.historic) {
        const innerState = pruneAgentEdits(
          historic.innerState,
          reduced.historic,
        )
        historic = opts.withoutUndoStep
          ? {...historic, innerState}
          : historicWrappedReducer(historic, setInnerHistoricState(innerState))
      }

      ahistoric = reduced.ahistoric
      ephemeral = reduced.ephemeral
    } else {
      const newHistoric = historicWrappedReducer(historic, action)
      if (newHistoric === historic) return prevState
      historic = newHistoric
    }

    const persistent =
      historic === prevState.$persistent.historic &&
      ahistoric === prevState.$persistent.ahistoric
        ? prevState.$persistent
        : {historic, ahistoric}

    return {
      $persistent: persistent,
      ephemeral,
    }
  }
}

const _pushTemporaryAction = actionCreator(
  '@history/pushTempAction',
  (input: {
    id: number
    originalAction: typeof reduceParts.ActionType
    beneathPreview?: boolean
    withoutUndoStep?: boolean
  }) => input,
)

const _discardTemporaryAction = actionCreator(
  '@history/discardTempAction',
  (id: number) => id,
)

const _commitTemporaryAction = actionCreator(
  '@history/commitTempAction',
  (id: number) => id,
)

interface ITempActionGroup {
  push(
    originalAction: typeof reduceParts.ActionType,
    opts?: {beneathPreview?: boolean; withoutUndoStep?: boolean},
  ): typeof _pushTemporaryAction.ActionType
  discard(): typeof _discardTemporaryAction.ActionType
  commit(): typeof _commitTemporaryAction.ActionType
}

let lastTempActionGroupId = 0

export const tempActionGroup = (): ITempActionGroup => {
  const id = lastTempActionGroupId++

  const push: ITempActionGroup['push'] = (originalAction, opts) =>
    _pushTemporaryAction({
      id,
      originalAction: originalAction,
      beneathPreview: opts?.beneathPreview,
      withoutUndoStep: opts?.withoutUndoStep,
    })

  const discard = () => _discardTemporaryAction(id)
  const commit = () => _commitTemporaryAction(id)

  return {
    push,
    discard,
    commit,
  }
}

/** Changes the preview layer, making one if there is none. */
export const _editPreviewLayer = actionCreator(
  '@previewLayer/edit',
  (input: {
    originalAction: typeof reduceParts.ActionType
    env: ApplyChangesEnv
  }) => input,
)

/** Makes what the preview layer shows permanent, as one undo step. */
export const _commitPreviewLayer = actionCreator('@previewLayer/commit')

export const _discardPreviewLayer = actionCreator('@previewLayer/discard')

const stepKey = (p: PermanentState) =>
  p.$persistent.historic.currentCommitHash ?? ''

const historicOf = (p: PermanentState) => p.$persistent.historic.innerState

const withHistoric = (
  p: PermanentState,
  historic: StudioPersistentState['historic'],
): PermanentState =>
  historic === p.$persistent.historic
    ? p
    : {...p, $persistent: {...p.$persistent, historic}}

/** What Studio shows as its historic state, before any temp action. */
const shownHistoric = (p: PermanentState, layer: PreviewLayer | undefined) =>
  layer ? layer.steps[stepKey(p)].view : historicOf(p)

/** Records what the layer shows at the current step; forgets dropped steps. */
function withStep(
  layer: PreviewLayer,
  permanent: PermanentState,
  view: Historic,
): PreviewLayer {
  const {commitsByHash} = permanent.$persistent.historic
  const steps: PreviewLayer['steps'] = {}
  for (const [key, step] of Object.entries(layer.steps)) {
    if (key === '' || commitsByHash[key]) steps[key] = step
  }
  steps[stepKey(permanent)] = {base: historicOf(permanent), view}
  return {...layer, steps}
}

/** An edit made on what the layer shows: lands beneath the layer and on it. */
function editThroughLayer(
  permanent: PermanentState,
  layer: PreviewLayer,
  action: typeof reduceParts.ActionType,
): {permanent: PermanentState; layer: PreviewLayer} {
  const shown: StudioState = {
    historic: shownHistoric(permanent, layer),
    ahistoric: permanent.$persistent.ahistoric,
    ephemeral: permanent.ephemeral,
  }
  const edited = action.payload(shown)
  if (edited === shown) return {permanent, layer}

  const historic = applyChanges(
    shown.historic,
    edited.historic,
    historicOf(permanent),
    layer.env,
  )
  let next = permanentReducer(
    permanent,
    reduceParts(() => ({...edited, historic})),
  )
  if (
    stepKey(next) === stepKey(permanent) &&
    !jsonEqual(shown.historic, edited.historic)
  ) {
    // Only the layer changed (say, a keyframe it added was deleted). It still
    // has to be undone in its turn.
    next = withHistoric(next, pushEmptyCommit(next.$persistent.historic))
  }
  const view = pruneAgentEdits(shown.historic, edited.historic)
  return {permanent: next, layer: withStep(layer, next, view)}
}

/** The layer after the state beneath it changed (undo, redo, a file loaded). */
function moveLayer(
  layer: PreviewLayer,
  from: PermanentState,
  to: PermanentState,
): PreviewLayer {
  if (historicOf(from) === historicOf(to) && stepKey(from) === stepKey(to)) {
    return layer
  }
  const known = layer.steps[stepKey(to)]
  const view =
    known && jsonEqual(known.base, historicOf(to))
      ? known.view
      : carryAgentEdits(
          applyChanges(
            historicOf(from),
            shownHistoric(from, layer),
            historicOf(to),
            layer.env,
          ),
          historicOf(to),
          shownHistoric(from, layer),
        )
  return withStep(layer, to, view)
}

function editLayer(
  permanent: PermanentState,
  prev: PreviewLayer | undefined,
  {originalAction, env}: (typeof _editPreviewLayer.ActionType)['payload'],
): PreviewLayer | undefined {
  const before = shownHistoric(permanent, prev)
  const after = originalAction.payload({
    historic: before,
    ahistoric: permanent.$persistent.ahistoric,
    ephemeral: permanent.ephemeral,
  }).historic
  if (jsonEqual(after, before)) return prev

  const layer = prev ?? withStep({steps: {}, env}, permanent, before)
  const {listOfCommitHashes} = permanent.$persistent.historic
  const indexOf = (key: string) => listOfCommitHashes.indexOf(key)
  const current = stepKey(permanent)
  const steps: PreviewLayer['steps'] = {}
  for (const [key, step] of Object.entries(layer.steps)) {
    // The edit shows at every other step too. Steps still to be redone keep
    // what the person did in them.
    const view =
      key === current
        ? after
        : indexOf(key) < indexOf(current)
          ? applyChanges(before, after, step.view, env)
          : applyChanges(before, step.view, after, env)
    steps[key] = {...step, view: markAgentEdits(step.view, view, step.base)}
  }
  return {steps, env}
}

export const studioReducer: ReduxReducer<FullStudioState> = (
  prevState: FullStudioState | undefined,
  action: unknown,
): FullStudioState => {
  if (!prevState) {
    const permanent = permanentReducer(undefined, action)
    return {
      $temps: {
        permanent: permanent,
        tempActions: [],
      },
      $persistent: permanent.$persistent,
      historic: permanent.$persistent.historic.innerState,
      ahistoric: permanent.$persistent.ahistoric,
      ephemeral: permanent.ephemeral,
    }
  } else {
    let {tempActions, permanent, previewLayer} = prevState.$temps
    let actionToPassInToPermanentReducer: unknown = undefined
    let beneathPreview = false
    let withoutUndoStep = false

    if (_pushTemporaryAction.is(action)) {
      tempActions = [...tempActions, action]
    } else if (_commitTemporaryAction.is(action)) {
      const toCommit = tempActions.find((a) => a.payload.id === action.payload)
      if (!toCommit) {
        logger.error(
          `Comitting temp action group ${action.payload} isn't possible as this group doesn't exist`,
        )
      } else {
        actionToPassInToPermanentReducer = toCommit.payload.originalAction
        withoutUndoStep = !!toCommit.payload.withoutUndoStep
        beneathPreview = withoutUndoStep || !!toCommit.payload.beneathPreview
        tempActions = tempActions.filter((a) => a.payload.id !== action.payload)
      }
    } else if (_discardTemporaryAction.is(action)) {
      tempActions = tempActions.filter((a) => a.payload.id !== action.payload)
    } else if (_editPreviewLayer.is(action)) {
      previewLayer = editLayer(permanent, previewLayer, action.payload)
      if (
        previewLayer &&
        sameApartFromAgentEdits(
          shownHistoric(permanent, previewLayer),
          historicOf(permanent),
        )
      ) {
        // The edits come to nothing, so there is nothing to apply or discard.
        permanent = withHistoric(
          permanent,
          dropEmptyCommits(permanent.$persistent.historic),
        )
        previewLayer = undefined
      }
    } else if (
      _commitPreviewLayer.is(action) ||
      _discardPreviewLayer.is(action)
    ) {
      if (previewLayer) {
        const historic = shownHistoric(permanent, previewLayer)
        permanent = withHistoric(
          permanent,
          dropEmptyCommits(permanent.$persistent.historic),
        )
        if (_commitPreviewLayer.is(action)) {
          permanent = permanentReducer(
            permanent,
            reduceParts((s) => ({...s, historic})),
          )
        }
        previewLayer = undefined
      }
    } else {
      actionToPassInToPermanentReducer = action
    }

    if (actionToPassInToPermanentReducer) {
      if (
        previewLayer &&
        !beneathPreview &&
        reduceParts.is(actionToPassInToPermanentReducer)
      ) {
        const edited = editThroughLayer(
          permanent,
          previewLayer,
          actionToPassInToPermanentReducer,
        )
        permanent = edited.permanent
        previewLayer = edited.layer
      } else {
        const before = permanent
        permanent = permanentReducer(before, actionToPassInToPermanentReducer, {
          withoutUndoStep,
        })
        if (previewLayer) {
          previewLayer = moveLayer(previewLayer, before, permanent)
        }
      }
    }

    let surface: StudioState = {
      historic: shownHistoric(permanent, previewLayer),
      ahistoric: permanent.$persistent.ahistoric,
      ephemeral: permanent.ephemeral,
    }

    for (const tempAction of tempActions) {
      const orig = tempAction.payload.originalAction

      surface = orig.payload(surface)
    }

    return {
      $temps: {
        tempActions,
        permanent,
        previewLayer,
      },
      $persistent: permanent.$persistent,
      ...surface,
    }
  }
}
