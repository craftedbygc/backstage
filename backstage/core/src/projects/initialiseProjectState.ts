import type {Studio} from '@unseenco/backstage/studio/Studio'
import delay from '@unseenco/backstage-shared/utils/delay'
import {original} from 'immer'
import {val} from '@unseenco/backstage/dataverse'
import type Project from './Project'
import type {OnDiskState} from './store/storeTypes'
import globals from '@unseenco/backstage-shared/globals'
import {
  projectStateContentHash,
  rememberStateContent,
} from '@unseenco/backstage-shared/utils/projectStateContentHash'

/**
 * @remarks
 * TODO this could be turned into a simple prism, like:
 * `editor.isReady: Prism<{isReady: true} | {isReady: false, reason: 'conflictBetweenDiskStateAndBrowserState'}>`
 */
export default async function initialiseProjectState(
  studio: Studio,
  project: Project,
  onDiskState: OnDiskState | undefined,
) {
  /*
   * If in the future we move to IndexedDB to store the state, we'll have
   * to deal with it being async (as opposed to localStorage that is synchronous.)
   * so here we're artifically delaying the loading of the state to make sure users
   * don't count on the state always being already loaded synchronously
   */
  await delay(0)

  const {projectId} = project.address
  const opts = {
    // Undoing the first load would leave the project without any state.
    withoutUndoStep: !val(studio.atomP.historic.coreByProject[projectId]),
  }

  studio.transaction(({drafts}) => {
    drafts.ephemeral.coreByProject[projectId] = {
      lastExportedObject: null,
      loadingState: {type: 'loading'},
    }

    drafts.ahistoric.coreByProject[projectId] ??= {
      ahistoricStuff: '',
    }

    function useInitialState() {
      drafts.ephemeral.coreByProject[projectId].loadingState = {
        type: 'loaded',
      }

      drafts.historic.coreByProject[projectId] = {
        sheetsById: {},
        definitionVersion: globals.currentProjectStateDefinitionVersion,
        revisionHistory: [],
      }
    }

    function useOnDiskState(state: OnDiskState) {
      drafts.ephemeral.coreByProject[projectId].loadingState = {
        type: 'loaded',
      }

      drafts.historic.coreByProject[projectId] = state
      rememberContent(state)
    }

    function rememberContent(state: OnDiskState, history?: string[]) {
      const ahistoric = drafts.ahistoric.coreByProject[projectId]!
      ahistoric.contentHashByRevision = rememberStateContent(
        ahistoric.contentHashByRevision,
        state,
        history,
      )
    }

    function useBrowserState() {
      drafts.ephemeral.coreByProject[projectId].loadingState = {
        type: 'loaded',
      }
    }

    function browserStateIsNotBasedOnDiskState(onDiskState: OnDiskState) {
      drafts.ephemeral.coreByProject[projectId].loadingState = {
        type: 'browserStateIsNotBasedOnDiskState',
        onDiskState,
      }
    }

    const browserState = original(drafts.historic)?.coreByProject[projectId]

    if (!browserState) {
      if (!onDiskState) {
        useInitialState()
      } else {
        useOnDiskState(onDiskState)
      }
    } else {
      if (!onDiskState) {
        useBrowserState()
      } else {
        if (
          browserState.revisionHistory.indexOf(
            onDiskState.revisionHistory[0],
          ) == -1
        ) {
          browserStateIsNotBasedOnDiskState(onDiskState)
          return
        }

        // Studio knows this revision, but a git merge or a hand edit can change
        // the file without giving it a new one.
        const knownHash =
          drafts.ahistoric.coreByProject[projectId]!.contentHashByRevision?.[
            onDiskState.revisionHistory[0]
          ]
        if (
          knownHash === undefined ||
          knownHash === projectStateContentHash(onDiskState)
        ) {
          useBrowserState()
          if (knownHash === undefined) {
            rememberContent(onDiskState, browserState.revisionHistory)
          }
        } else if (projectStateContentHash(browserState) === knownHash) {
          // Nothing unsaved in the browser, so there's nothing to ask about.
          useOnDiskState(onDiskState)
        } else {
          browserStateIsNotBasedOnDiskState(onDiskState)
        }
      }
    }
  }, opts)
}
