import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/graphEditorColors'
import type {
  PathToProp_Encoded,
  ProjectAddress,
  SheetAddress,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import type {StrictRecord} from '@unseenco/backstage-shared/utils/types'
import type {PointableSet} from '@unseenco/backstage-shared/utils/PointableSet'
import type {ChangeLocation} from '@unseenco/backstage/studio/remoteVersions/changedProps'
import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {
  ObjectAddressKey,
  PaneInstanceId,
  ProjectId,
  SequenceMarkerId,
  SheetId,
  UIPanelId,
} from '@unseenco/backstage-shared/utils/ids'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'

export type PanelPosition = {
  /**
   * `'px'`: each distance is in CSS pixels from its window edge, so the pane
   * keeps its size when the window resizes. Absent: distances are fractions
   * of the window's size, and the pane scales with the window.
   */
  unit?: 'px'
  /**
   * With `unit: 'px'`: the pane is as tall as its content (never taller than
   * the window) and `bottom` is ignored. Cleared once its height is resized.
   */
  autoHeight?: true
  edges: {
    left: {
      from: 'screenLeft' | 'screenRight'
      distance: number
    }
    right: {
      from: 'screenLeft' | 'screenRight'
      distance: number
    }
    top: {
      from: 'screenTop' | 'screenBottom'
      distance: number
    }
    bottom: {
      from: 'screenTop' | 'screenBottom'
      distance: number
    }
  }
}

type Panels = {
  sequenceEditor?: {
    /** Width in px of the sequencer's left (names) column. Unset = auto. */
    leftWidth?: number
    /** Height in px of the easing popover's curve canvas. Unset = default. */
    easingCanvasHeight?: number
    graphEditor?: {
      isOpen?: boolean
      height?: number
    }
  }
  objectEditor?: {}
  outlinePanel?: {
    selection?: OutlineSelectionState[]
  }
}

export type OutlineSelectionState =
  | ({type: 'Project'} & ProjectAddress)
  | ({type: 'Sheet'} & WithoutSheetInstance<SheetAddress>)
  | ({type: 'SheetVariant'} & WithoutSheetInstance<SheetAddress> & {
        variant: SequenceVariantId
      })
  | ({type: 'SheetObject'} & WithoutSheetInstance<SheetObjectAddress>)

export type OutlineSelectable = Project | Sheet | SheetObject
export type OutlineSelection = OutlineSelectable[]

type PaneInstanceDescriptor = {
  instanceId: PaneInstanceId
  paneClass: string
}

/**
 * Marker allows you to mark notable positions in your sequence.
 *
 * See root {@link StudioHistoricState}
 */
export type StudioHistoricStateSequenceEditorMarker = {
  id: SequenceMarkerId
  label?: string
  /**
   * The position this marker takes in the sequence.
   *
   * Usually, this value is measured in seconds, but the unit could be varied based on the kind of
   * unit you're using for mapping to the position (e.g. Position=1 = 10px of scrolling)
   */
  position: number
}

/**
 * See parent {@link StudioHistoricStateProject}.
 * See root {@link StudioHistoricState}
 */
type StudioHistoricStateProjectSheet = {
  /** The sequence variant currently being edited in the studio UI */
  activeSequenceVariant?: SequenceVariantId
  sequenceEditor: {
    markerSet?: PointableSet<
      SequenceMarkerId,
      StudioHistoricStateSequenceEditorMarker
    >
    selectedPropsByObject: StrictRecord<
      ObjectAddressKey,
      StrictRecord<PathToProp_Encoded, keyof typeof graphEditorColors>
    >
  }
}

/** See {@link StudioHistoricState} */
type StudioHistoricStateProject = {
  stateBySheetId: StrictRecord<SheetId, StudioHistoricStateProjectSheet>
}

export type DockedLayoutSizes = {
  outlineWidth?: number
  detailsWidth?: number
  sequencerHeight?: number
}

/** A prop an agent set last. See `store/agentEdits.ts`. */
export type StudioHistoricStateAgentEdit = {
  projectId: string
  sheetId: string
  /** Where in the sheet the agent's change is. */
  locations: ChangeLocation[]
  /** Hash of what the agent left there. */
  hash: string
}

export type StudioHistoricState = {
  projects: {
    stateByProjectId: StrictRecord<ProjectId, StudioHistoricStateProject>
  }

  /**
   * When true, studio panels are arranged in a fixed dock layout around a
   * center viewport instead of floating over the page.
   */
  dockedMode?: boolean
  dockedLayout?: DockedLayoutSizes

  /** Panels can contain panes */
  panels?: Panels
  /** Panels can contain panes */
  panelPositions?: {[panelId in UIPanelId]?: PanelPosition}
  // This is misspelled, but I think some users are dependent on the exact shape of this stored JSON
  // So, we cannot easily change it without providing backwards compatibility.
  panelInstanceDesceriptors: StrictRecord<
    PaneInstanceId,
    PaneInstanceDescriptor
  >
  autoKey: boolean
  /** The props an agent set last, among all projects. Not in saved states. */
  agentEdits?: Record<string, StudioHistoricStateAgentEdit>
  coreByProject: Record<ProjectId, ProjectState_Historic>
}
