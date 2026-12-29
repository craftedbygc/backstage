import type {ProjectState} from '@unseenco/backstage/projects/store/storeTypes'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {
  PaneInstanceId,
  ProjectId,
  SheetId,
  UIPanelId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  IRange,
  SerializableMap,
  StrictRecord,
} from '@unseenco/backstage-shared/utils/types'
import type {PreviewSizes} from '@unseenco/backstage-shared/devServerProtocol'
import type {PointableSet} from '@unseenco/backstage-shared/utils/PointableSet'
import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {PanelPosition} from './historic'
import type {PanePlace} from '@unseenco/backstage/studio/panels/SinglePane/anchorPane'

export type KeyframeWithPathToPropFromCommonRoot = {
  pathToProp: (string | number)[]
  keyframe: Keyframe
}

export type UserSettingValue = string | number | boolean | PreviewSizes

export type OpenPane = {
  paneClass: string
  /** Set by the extension; the definition's title otherwise. */
  title?: string
  /** Among the open panes of its class, from 1. */
  number: number
  /** How many steps it opened away from its default position. */
  cascade?: number
}

/** Floating panes that share one card, as its tabs. */
export type MergedPanes = {
  /** In tab order. Outline, Details and the sequencer stay in it when closed. */
  panels: UIPanelId[]
  /** The tab that shows, unless it's closed (see `shownTab`). */
  active?: UIPanelId
  /** Where the card is until it's moved. */
  origin: PanelPosition
}

export type StudioAhistoricState = {
  /**
   * undefined means the outline menu is pinned
   */
  pinOutline?: boolean
  /**
   * Fuzzy filter typed into the outline panel's search field.
   * undefined (or empty) means no filter.
   */
  outlineSearchQuery?: string
  /**
   * undefined means the detail panel is pinned
   */
  pinDetails?: boolean
  pinNotifications?: boolean
  /**
   * undefined means the sequence editor panel is pinned
   */
  pinSequenceEditor?: boolean
  /**
   * The open extension panes, by id, in the order they were opened. Docking one
   * moves it to the end.
   */
  panes?: StrictRecord<PaneInstanceId, OpenPane>
  /**
   * The panes that float in docked mode too, instead of sitting in the side
   * column. Kept after closing, as `paneStates` is.
   */
  floatingPanes?: StrictRecord<PaneInstanceId, true>
  /**
   * Merged floating panes, by the id their card's position is stored under in
   * `historic.panelPositions`.
   */
  mergedPanes?: StrictRecord<UIPanelId, MergedPanes>
  /** The pane of the single pane layout. */
  singlePane?: {
    /** Where it was dragged to. */
    place?: PanePlace
    width?: number
    collapsed?: boolean
  }
  /** The pane showing in the side column. Can be one that isn't in it any more. */
  activeDockedPane?: PaneInstanceId
  /**
   * What extension panes saved with `pane.setState()`. Kept after closing,
   * except for panes that are `multiple`.
   */
  paneStates?: StrictRecord<PaneInstanceId, SerializableMap>
  /**
   * What the user changed in the Settings pane, by setting id (see
   * `settings/definitions.ts`). Values are checked when read. Resetting
   * Studio's state keeps them.
   */
  userSettings?: Record<string, UserSettingValue>
  visibilityState: 'everythingIsHidden' | 'everythingIsVisible'
  /**
   * When true, studio panels are arranged in a fixed dock layout around a
   * center viewport instead of floating over the page. `undefined` until the
   * user picks a layout, and means true: read it with `isDockedMode()`.
   */
  dockedMode?: boolean
  /** The size docked Studio shows the page at. undefined: the page itself. */
  devicePreview?: {
    /** The id of one of the preview sizes (see `previewDevices.ts`). */
    device: string
    /** On its side. */
    rotated?: boolean
  }
  clipboard?: {
    keyframesWithRelativePaths?: KeyframeWithPathToPropFromCommonRoot[]
    // future clipboard data goes here
  }
  theTrigger: {
    position: {
      closestCorner: 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
      distanceFromHorizontalEdge: number
      distanceFromVerticalEdge: number
    }
  }
  projects: {
    stateByProjectId: StrictRecord<
      ProjectId,
      {
        collapsedItemsInOutline?: StrictRecord<string, boolean>
        stateBySheetId: StrictRecord<
          SheetId,
          {
            sequence?: {
              /**
               * Stores the zoom level and scroll position of the sequence editor panel
               * for this particular sheet.
               */
              clippedSpaceRange?: IRange

              /**
               * @remarks
               * We just added this in 0.4.8. Because of that, we defined this as an optional
               * prop, so that a user upgrading from 0.4.7 where `focusRange` did not exist,
               * would not be shown an error.
               *
               * Basically, as the store's state evolves, it should always be backwards-compatible.
               * In other words, the state of `<0.4.8` should always be valid state for `>=0.4.8`.
               *
               * If that is not feasible, then we should write a migration script.
               */
              focusRange?: {
                enabled: boolean
                range: IRange
              }

              /**
               * Whether sequence playback should loop.
               * `undefined` is treated as `true` so existing Space behavior is preserved.
               */
              looping?: boolean

              collapsableItems?: PointableSet<
                StudioSheetItemKey,
                {
                  isCollapsed: boolean
                }
              >
            }
          }
        >
      }
    >
  }
  coreByProject: {[projectId in ProjectId]: ProjectState['ahistoric']}
}
