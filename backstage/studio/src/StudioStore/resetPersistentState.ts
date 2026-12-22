import type {StudioPersistentState} from '@unseenco/backstage/studio/store'
import type {
  StudioAhistoricState,
  StudioHistoricState,
} from '@unseenco/backstage/studio/store/types'

function getStudioOnlyAhistoricInitialState(): Omit<
  StudioAhistoricState,
  'coreByProject'
> {
  return {
    visibilityState: 'everythingIsVisible',
    theTrigger: {
      position: {
        closestCorner: 'bottomLeft',
        distanceFromHorizontalEdge: 0.02,
        distanceFromVerticalEdge: 0.02,
      },
    },
    projects: {
      stateByProjectId: {},
    },
  }
}

function getStudioOnlyHistoricInitialState(): Omit<
  StudioHistoricState,
  'coreByProject'
> {
  return {
    projects: {
      stateByProjectId: {},
    },
    autoKey: true,
    panelInstanceDesceriptors: {},
  }
}

export function resetStudioFieldsInPersistentState(
  state: StudioPersistentState,
): StudioPersistentState {
  return {
    historic: {
      ...state.historic,
      currentCommitHash: undefined,
      commitsByHash: {},
      listOfCommitHashes: [],
      innerState: {
        ...getStudioOnlyHistoricInitialState(),
        coreByProject: state.historic.innerState.coreByProject,
      },
    },
    ahistoric: {
      ...getStudioOnlyAhistoricInitialState(),
      ...(state.ahistoric.userSettings
        ? {userSettings: state.ahistoric.userSettings}
        : {}),
      coreByProject: state.ahistoric.coreByProject,
    },
  }
}

export function resetProjectFieldsInPersistentState(
  state: StudioPersistentState,
): StudioPersistentState {
  return {
    historic: {
      ...state.historic,
      currentCommitHash: undefined,
      commitsByHash: {},
      listOfCommitHashes: [],
      innerState: {
        ...state.historic.innerState,
        coreByProject: {},
      },
    },
    ahistoric: {
      ...state.ahistoric,
      coreByProject: {},
    },
  }
}
