import type {
  ObjectAddressKey,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  SerializableMap,
  StrictRecord,
} from '@unseenco/backstage-shared/utils/types'
import type {ContentHashByRevision} from '@unseenco/backstage-shared/utils/projectStateContentHash'
import type {SheetState_Historic} from './types/SheetState_Historic'

type ProjectLoadingState =
  | {type: 'loading'}
  | {type: 'loaded'}
  | {
      type: 'browserStateIsNotBasedOnDiskState'
      onDiskState: OnDiskState
    }

/**
 * Ahistoric sheet state — persisted but not undo-able.
 */
export interface SheetAhistoricState {
  staticOverrides: {
    byObject: StrictRecord<ObjectAddressKey, SerializableMap>
  }
  /**
   * Outline namespace folders configured via `sheet.declareOutlineNamespace()`
   * and `sheet.setOutlineNamespaceCollapsed()`.
   */
  outlineNamespaces?: StrictRecord<
    string,
    {
      defaultCollapsed?: boolean
      collapsed?: boolean
    }
  >
}

/**
 * Ahistoric state is persisted, but its changes
 * are not undoable.
 */
export interface ProjectAhistoricState {
  ahistoricStuff: string
  /**
   * What the project's state file contained at each revision Studio saved or
   * loaded. A file with a known revision but other content was edited or merged
   * by hand. See `initialiseProjectState()`.
   */
  contentHashByRevision?: ContentHashByRevision
  sheetsById?: StrictRecord<SheetId, SheetAhistoricState>
}

/**
 * Ephemeral state is neither persisted nor undoable
 */
export interface ProjectEphemeralState {
  loadingState: ProjectLoadingState
  lastExportedObject: null | OnDiskState
}

/**
 * This is the state of each project that is consumable by `@unseenco/backstage`.
 * If the studio is present, this part of the state joins the studio's historic state,
 * at {@link StudioHistoricState.coreByProject}
 */
export interface ProjectState_Historic {
  sheetsById: StrictRecord<SheetId, SheetState_Historic>
  /**
   * The last 50 revision IDs this state is based on, starting with the most recent one.
   * The most recent one is the revision ID of this state
   */
  revisionHistory: string[]
  definitionVersion: string
}

export interface ProjectState {
  historic: ProjectState_Historic
  ahistoric: ProjectAhistoricState
  ephemeral: ProjectEphemeralState
}

export interface OnDiskState extends ProjectState_Historic {}
